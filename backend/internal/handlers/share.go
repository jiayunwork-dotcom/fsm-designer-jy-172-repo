package handlers

import (
	"net/http"

	"github.com/fsm-designer/backend/internal/database"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type ShareHandler struct{}

func NewShareHandler() *ShareHandler {
	return &ShareHandler{}
}

type ShareRequest struct {
	Email      string `json:"email" binding:"required,email"`
	Permission string `json:"permission" binding:"required,oneof=read write"`
}

type Collaborator struct {
	UserID     uuid.UUID `json:"user_id"`
	Username   string    `json:"username"`
	Email      string    `json:"email"`
	Permission string    `json:"permission"`
}

func (h *ShareHandler) List(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	smHandler := NewStateMachineHandler()
	_, ok := smHandler.checkPermission(c, smID, "read")
	if !ok {
		return
	}

	rows, err := database.DB.Query(`
		SELECT u.id, u.username, u.email, c.permission
		FROM collaborations c
		JOIN users u ON u.id = c.user_id
		WHERE c.state_machine_id = $1
	`, smID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var collaborators []Collaborator
	for rows.Next() {
		var col Collaborator
		err := rows.Scan(&col.UserID, &col.Username, &col.Email, &col.Permission)
		if err != nil {
			continue
		}
		collaborators = append(collaborators, col)
	}

	c.JSON(http.StatusOK, collaborators)
}

func (h *ShareHandler) Add(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	smHandler := NewStateMachineHandler()
	_, ok := smHandler.checkPermission(c, smID, "owner")
	if !ok {
		return
	}

	var req ShareRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var userID uuid.UUID
	err = database.DB.QueryRow("SELECT id FROM users WHERE email = $1", req.Email).Scan(&userID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "User not found"})
		return
	}

	var ownerID uuid.UUID
	database.DB.QueryRow("SELECT user_id FROM state_machines WHERE id = $1", smID).Scan(&ownerID)
	if userID == ownerID {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Cannot share with owner"})
		return
	}

	_, err = database.DB.Exec(`
		INSERT INTO collaborations (state_machine_id, user_id, permission)
		VALUES ($1, $2, $3)
		ON CONFLICT (state_machine_id, user_id) DO UPDATE SET permission = $3
	`, smID, userID, req.Permission)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to add collaborator"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Collaborator added"})
}

func (h *ShareHandler) Remove(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	userID, err := uuid.Parse(c.Param("userId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user ID"})
		return
	}

	smHandler := NewStateMachineHandler()
	_, ok := smHandler.checkPermission(c, smID, "owner")
	if !ok {
		return
	}

	_, err = database.DB.Exec(
		"DELETE FROM collaborations WHERE state_machine_id = $1 AND user_id = $2",
		smID, userID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to remove collaborator"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Collaborator removed"})
}

func (h *ShareHandler) UpdatePermission(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	userID, err := uuid.Parse(c.Param("userId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user ID"})
		return
	}

	smHandler := NewStateMachineHandler()
	_, ok := smHandler.checkPermission(c, smID, "owner")
	if !ok {
		return
	}

	var req struct {
		Permission string `json:"permission" binding:"required,oneof=read write"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	_, err = database.DB.Exec(
		"UPDATE collaborations SET permission = $1 WHERE state_machine_id = $2 AND user_id = $3",
		req.Permission, smID, userID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update permission"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Permission updated"})
}
