package handlers

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type WSMessage struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
}

type CursorPosition struct {
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	UserID   string  `json:"user_id"`
	Username string  `json:"username"`
	Color    string  `json:"color"`
}

type SelectionInfo struct {
	NodeID   string `json:"node_id,omitempty"`
	EdgeID   string `json:"edge_id,omitempty"`
	UserID   string `json:"user_id"`
	Username string `json:"username"`
	Color    string `json:"color"`
}

type Operation struct {
	OpID      string          `json:"op_id"`
	OpType    string          `json:"op_type"`
	UserID    string          `json:"user_id"`
	Username  string          `json:"username"`
	Timestamp int64           `json:"timestamp"`
	Data      json.RawMessage `json:"data"`
}

type Client struct {
	conn      *websocket.Conn
	userID    string
	username  string
	color     string
	smID      string
	send      chan []byte
}

type Room struct {
	smID        string
	clients     map[string]*Client
	operations  []Operation
	lock        sync.RWMutex
	cursors     map[string]CursorPosition
	selections  map[string]SelectionInfo
	editLock    map[string]string
}

var (
	upgrader = websocket.Upgrader{
		CheckOrigin: func(r *http.Request) bool { return true },
	}
	rooms   = make(map[string]*Room)
	roomsMu sync.RWMutex
	colors  = []string{"#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4", "#FFEAA7", "#DDA0DD", "#98D8C8", "#F7DC6F"}
)

func getRoom(smID string) *Room {
	roomsMu.RLock()
	room, exists := rooms[smID]
	roomsMu.RUnlock()

	if !exists {
		roomsMu.Lock()
		room = &Room{
			smID:       smID,
			clients:    make(map[string]*Client),
			cursors:    make(map[string]CursorPosition),
			selections: make(map[string]SelectionInfo),
			editLock:   make(map[string]string),
		}
		rooms[smID] = room
		roomsMu.Unlock()
	}
	return room
}

func (r *Room) addClient(client *Client) {
	r.lock.Lock()
	r.clients[client.userID] = client
	r.lock.Unlock()

	r.broadcastUserList()
}

func (r *Room) removeClient(userID string) {
	r.lock.Lock()
	delete(r.clients, userID)
	delete(r.cursors, userID)
	for nodeID, editor := range r.editLock {
		if editor == userID {
			delete(r.editLock, nodeID)
		}
	}
	r.lock.Unlock()

	r.broadcastUserList()
}

func (r *Room) broadcast(msg []byte, excludeUserID string) {
	r.lock.RLock()
	defer r.lock.RUnlock()

	for userID, client := range r.clients {
		if userID == excludeUserID {
			continue
		}
		select {
		case client.send <- msg:
		default:
			close(client.send)
			delete(r.clients, userID)
		}
	}
}

func (r *Room) broadcastUserList() {
	r.lock.RLock()
	users := make([]gin.H, 0, len(r.clients))
	for _, client := range r.clients {
		users = append(users, gin.H{
			"user_id":  client.userID,
			"username": client.username,
			"color":    client.color,
		})
	}
	r.lock.RUnlock()

	msg, _ := json.Marshal(WSMessage{
		Type: "user_list",
		Payload: json.RawMessage(func() []byte {
			b, _ := json.Marshal(users)
			return b
		}()),
	})
	r.broadcast(msg, "")
}

func (h *StateMachineHandler) WebSocket(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	userID, ok := h.checkPermission(c, smID, "read")
	if !ok {
		return
	}
	username := c.MustGet("username").(string)

	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Println("WebSocket upgrade error:", err)
		return
	}

	client := &Client{
		conn:     conn,
		userID:   userID.String(),
		username: username,
		color:    colors[int(time.Now().UnixNano())%len(colors)],
		smID:     smID.String(),
		send:     make(chan []byte, 256),
	}

	room := getRoom(smID.String())
	room.addClient(client)

	go client.readPump(room)
	go client.writePump(room)

	initMsg, _ := json.Marshal(WSMessage{
		Type: "init",
		Payload: json.RawMessage(func() []byte {
			b, _ := json.Marshal(gin.H{
				"user_id":  client.userID,
				"username": client.username,
				"color":    client.color,
			})
			return b
		}()),
	})
	client.send <- initMsg
}

func (c *Client) readPump(room *Room) {
	defer func() {
		room.removeClient(c.userID)
		c.conn.Close()
	}()

	c.conn.SetReadLimit(1024 * 1024)
	c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	for {
		_, rawMsg, err := c.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WebSocket error: %v", err)
			}
			break
		}

		var msg WSMessage
		if err := json.Unmarshal(rawMsg, &msg); err != nil {
			continue
		}

		c.handleMessage(room, &msg, rawMsg)
	}
}

func (c *Client) handleMessage(room *Room, msg *WSMessage, rawMsg []byte) {
	switch msg.Type {
	case "cursor":
		var cursor CursorPosition
		if err := json.Unmarshal(msg.Payload, &cursor); err != nil {
			return
		}
		cursor.UserID = c.userID
		cursor.Username = c.username
		cursor.Color = c.color

		room.lock.Lock()
		room.cursors[c.userID] = cursor
		room.lock.Unlock()

		broadcastMsg, _ := json.Marshal(WSMessage{
			Type:    "cursor",
			Payload: msg.Payload,
		})
		room.broadcast(broadcastMsg, c.userID)

	case "selection":
		var selection SelectionInfo
		if err := json.Unmarshal(msg.Payload, &selection); err != nil {
			return
		}
		selection.UserID = c.userID
		selection.Username = c.username
		selection.Color = c.color

		room.lock.Lock()
		room.selections[c.userID] = selection
		room.lock.Unlock()

		broadcastMsg, _ := json.Marshal(WSMessage{
			Type:    "selection",
			Payload: msg.Payload,
		})
		room.broadcast(broadcastMsg, c.userID)

	case "operation":
		var op Operation
		if err := json.Unmarshal(msg.Payload, &op); err != nil {
			return
		}
		op.UserID = c.userID
		op.Username = c.username
		op.Timestamp = time.Now().UnixNano() / int64(time.Millisecond)

		room.lock.Lock()
		room.operations = append(room.operations, op)
		if len(room.operations) > 10000 {
			room.operations = room.operations[1000:]
		}
		room.lock.Unlock()

		opData, _ := json.Marshal(op)
		broadcastMsg, _ := json.Marshal(WSMessage{
			Type:    "operation",
			Payload: opData,
		})
		room.broadcast(broadcastMsg, c.userID)

	case "edit_lock":
		var lockReq struct {
			NodeID string `json:"node_id"`
			Action string `json:"action"`
		}
		if err := json.Unmarshal(msg.Payload, &lockReq); err != nil {
			return
		}

		room.lock.Lock()
		if lockReq.Action == "acquire" {
			if currentEditor, exists := room.editLock[lockReq.NodeID]; exists && currentEditor != c.userID {
				room.lock.Unlock()
				resp, _ := json.Marshal(WSMessage{
					Type: "edit_lock_denied",
					Payload: json.RawMessage(func() []byte {
						b, _ := json.Marshal(gin.H{"node_id": lockReq.NodeID, "editor": currentEditor})
						return b
					}()),
				})
				c.send <- resp
				return
			}
			room.editLock[lockReq.NodeID] = c.userID
		} else if lockReq.Action == "release" {
			if room.editLock[lockReq.NodeID] == c.userID {
				delete(room.editLock, lockReq.NodeID)
			}
		}
		room.lock.Unlock()

		broadcastMsg, _ := json.Marshal(WSMessage{
			Type: "edit_lock",
			Payload: json.RawMessage(func() []byte {
				b, _ := json.Marshal(gin.H{
					"node_id":  lockReq.NodeID,
					"user_id":  c.userID,
					"username": c.username,
					"color":    c.color,
					"action":   lockReq.Action,
				})
				return b
			}()),
		})
		room.broadcast(broadcastMsg, "")

	case "ping":
		c.conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"pong"}`))
	}
}

func (c *Client) writePump(room *Room) {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()

	for {
		select {
		case message, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := c.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}

		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}
