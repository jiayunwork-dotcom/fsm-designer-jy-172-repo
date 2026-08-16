package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"

	"github.com/fsm-designer/backend/internal/database"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type StateMachineHandler struct{}

func NewStateMachineHandler() *StateMachineHandler {
	return &StateMachineHandler{}
}

type StateMachine struct {
	ID          uuid.UUID       `json:"id"`
	UserID      uuid.UUID       `json:"user_id"`
	FolderID    *uuid.UUID      `json:"folder_id,omitempty"`
	Name        string          `json:"name"`
	Description string          `json:"description,omitempty"`
	Content     json.RawMessage `json:"content"`
	Thumbnail   string          `json:"thumbnail,omitempty"`
	IsPublic    bool            `json:"is_public"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
	Permission  string          `json:"permission,omitempty"`
}

type CreateStateMachineRequest struct {
	FolderID    *uuid.UUID      `json:"folder_id"`
	Name        string          `json:"name" binding:"required,max=255"`
	Description string          `json:"description"`
	Content     json.RawMessage `json:"content"`
}

type UpdateStateMachineRequest struct {
	FolderID    *uuid.UUID      `json:"folder_id"`
	Name        string          `json:"name" binding:"max=255"`
	Description string          `json:"description"`
	Content     json.RawMessage `json:"content"`
	Thumbnail   string          `json:"thumbnail"`
	IsPublic    *bool           `json:"is_public"`
}

type CreateVersionRequest struct {
	VersionTag  string          `json:"version_tag" binding:"max=50"`
	Description string          `json:"description"`
	Content     json.RawMessage `json:"content"`
}

func (h *StateMachineHandler) checkPermission(c *gin.Context, smID uuid.UUID, requiredPerm string) (uuid.UUID, bool) {
	userID := c.MustGet("userID").(uuid.UUID)

	var permission string
	err := database.DB.QueryRow(`
		SELECT COALESCE(c.permission, CASE WHEN sm.user_id = $1 THEN 'owner' ELSE NULL END)
		FROM state_machines sm
		LEFT JOIN collaborations c ON c.state_machine_id = sm.id AND c.user_id = $1
		WHERE sm.id = $2
	`, userID, smID).Scan(&permission)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "State machine not found"})
		return uuid.Nil, false
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return uuid.Nil, false
	}

	if permission == "" {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return uuid.Nil, false
	}

	permLevels := map[string]int{"read": 1, "write": 2, "owner": 3}
	if permLevels[permission] < permLevels[requiredPerm] {
		c.JSON(http.StatusForbidden, gin.H{"error": "Insufficient permissions"})
		return uuid.Nil, false
	}

	return userID, true
}

func (h *StateMachineHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	folderID := c.Query("folder_id")
	search := c.Query("search")

	query := `
		SELECT sm.id, sm.user_id, sm.folder_id, sm.name, sm.description,
		       sm.thumbnail, sm.is_public, sm.created_at, sm.updated_at,
		       COALESCE(c.permission, CASE WHEN sm.user_id = $1 THEN 'owner' END)
		FROM state_machines sm
		LEFT JOIN collaborations c ON c.state_machine_id = sm.id AND c.user_id = $1
		WHERE (sm.user_id = $1 OR c.user_id = $1)
	`
	args := []interface{}{userID}
	argIdx := 2

	if folderID != "" {
		query += ` AND sm.folder_id = $` + string(rune(argIdx+'0'))
		args = append(args, folderID)
		argIdx++
	} else {
		query += ` AND sm.folder_id IS NULL`
	}

	if search != "" {
		query += ` AND sm.name ILIKE $` + string(rune(argIdx+'0'))
		args = append(args, "%"+search+"%")
	}

	query += ` ORDER BY sm.updated_at DESC`

	rows, err := database.DB.Query(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var stateMachines []StateMachine
	for rows.Next() {
		var sm StateMachine
		sm.Content = json.RawMessage("{}")
		err := rows.Scan(&sm.ID, &sm.UserID, &sm.FolderID, &sm.Name, &sm.Description,
			&sm.Thumbnail, &sm.IsPublic, &sm.CreatedAt, &sm.UpdatedAt, &sm.Permission)
		if err != nil {
			continue
		}
		stateMachines = append(stateMachines, sm)
	}

	c.JSON(http.StatusOK, stateMachines)
}

func (h *StateMachineHandler) Create(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req CreateStateMachineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.Content == nil {
		req.Content = json.RawMessage(`{"nodes": [], "edges": [], "metadata": {}}`)
	}

	var sm StateMachine
	err := database.DB.QueryRow(`
		INSERT INTO state_machines (user_id, folder_id, name, description, content)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, user_id, folder_id, name, description, content,
		          thumbnail, is_public, created_at, updated_at
	`, userID, req.FolderID, req.Name, req.Description, req.Content).Scan(
		&sm.ID, &sm.UserID, &sm.FolderID, &sm.Name, &sm.Description, &sm.Content,
		&sm.Thumbnail, &sm.IsPublic, &sm.CreatedAt, &sm.UpdatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create state machine"})
		return
	}

	sm.Permission = "owner"
	c.JSON(http.StatusCreated, sm)
}

func (h *StateMachineHandler) Get(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	userID, ok := h.checkPermission(c, smID, "read")
	if !ok {
		return
	}

	var sm StateMachine
	err = database.DB.QueryRow(`
		SELECT sm.id, sm.user_id, sm.folder_id, sm.name, sm.description,
		       sm.content, sm.thumbnail, sm.is_public, sm.created_at, sm.updated_at,
		       COALESCE(c.permission, CASE WHEN sm.user_id = $1 THEN 'owner' END)
		FROM state_machines sm
		LEFT JOIN collaborations c ON c.state_machine_id = sm.id AND c.user_id = $1
		WHERE sm.id = $2
	`, userID, smID).Scan(
		&sm.ID, &sm.UserID, &sm.FolderID, &sm.Name, &sm.Description,
		&sm.Content, &sm.Thumbnail, &sm.IsPublic, &sm.CreatedAt, &sm.UpdatedAt, &sm.Permission,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	c.JSON(http.StatusOK, sm)
}

func (h *StateMachineHandler) Update(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	userID, ok := h.checkPermission(c, smID, "write")
	if !ok {
		return
	}

	var req UpdateStateMachineRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	query := `UPDATE state_machines SET updated_at = NOW()`
	args := []interface{}{}
	argIdx := 1

	if req.Name != "" {
		query += `, name = $` + string(rune(argIdx+'0'))
		args = append(args, req.Name)
		argIdx++
	}
	if req.Description != "" {
		query += `, description = $` + string(rune(argIdx+'0'))
		args = append(args, req.Description)
		argIdx++
	}
	if req.Content != nil {
		query += `, content = $` + string(rune(argIdx+'0'))
		args = append(args, req.Content)
		argIdx++
	}
	if req.Thumbnail != "" {
		query += `, thumbnail = $` + string(rune(argIdx+'0'))
		args = append(args, req.Thumbnail)
		argIdx++
	}
	if req.FolderID != nil {
		query += `, folder_id = $` + string(rune(argIdx+'0'))
		args = append(args, *req.FolderID)
		argIdx++
	}
	if req.IsPublic != nil {
		query += `, is_public = $` + string(rune(argIdx+'0'))
		args = append(args, *req.IsPublic)
		argIdx++
	}

	query += ` WHERE id = $` + string(rune(argIdx+'0'))
	args = append(args, smID)

	_, err = database.DB.Exec(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update"})
		return
	}

	var sm StateMachine
	database.DB.QueryRow(`
		SELECT id, user_id, folder_id, name, description, content,
		       thumbnail, is_public, created_at, updated_at
		FROM state_machines WHERE id = $1
	`, smID).Scan(
		&sm.ID, &sm.UserID, &sm.FolderID, &sm.Name, &sm.Description,
		&sm.Content, &sm.Thumbnail, &sm.IsPublic, &sm.CreatedAt, &sm.UpdatedAt,
	)
	sm.Permission = "write"
	if userID == sm.UserID {
		sm.Permission = "owner"
	}

	c.JSON(http.StatusOK, sm)
}

func (h *StateMachineHandler) Delete(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	_, ok := h.checkPermission(c, smID, "owner")
	if !ok {
		return
	}

	_, err = database.DB.Exec("DELETE FROM state_machines WHERE id = $1", smID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Deleted successfully"})
}

func (h *StateMachineHandler) CreateVersion(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	userID, ok := h.checkPermission(c, smID, "write")
	if !ok {
		return
	}

	var req CreateVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if req.Content == nil {
		var content json.RawMessage
		database.DB.QueryRow("SELECT content FROM state_machines WHERE id = $1", smID).Scan(&content)
		req.Content = content
	}

	var versionID uuid.UUID
	err = database.DB.QueryRow(`
		INSERT INTO state_machine_versions (state_machine_id, user_id, version_tag, description, content)
		VALUES ($1, $2, $3, $4, $5) RETURNING id
	`, smID, userID, req.VersionTag, req.Description, req.Content).Scan(&versionID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create version"})
		return
	}

	c.JSON(http.StatusCreated, gin.H{"id": versionID, "message": "Version created"})
}

func (h *StateMachineHandler) ListVersions(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	_, ok := h.checkPermission(c, smID, "read")
	if !ok {
		return
	}

	rows, err := database.DB.Query(`
		SELECT v.id, v.version_tag, v.description, v.created_at, u.username
		FROM state_machine_versions v
		JOIN users u ON u.id = v.user_id
		WHERE v.state_machine_id = $1
		ORDER BY v.created_at DESC
	`, smID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var versions []gin.H
	for rows.Next() {
		var id uuid.UUID
		var tag, description, username string
		var createdAt time.Time
		err := rows.Scan(&id, &tag, &description, &createdAt, &username)
		if err != nil {
			continue
		}
		versions = append(versions, gin.H{
			"id":          id,
			"version_tag": tag,
			"description": description,
			"created_at":  createdAt,
			"created_by":  username,
		})
	}

	c.JSON(http.StatusOK, versions)
}

func (h *StateMachineHandler) GetVersion(c *gin.Context) {
	smID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid state machine ID"})
		return
	}

	versionID, err := uuid.Parse(c.Param("versionId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid version ID"})
		return
	}

	_, ok := h.checkPermission(c, smID, "read")
	if !ok {
		return
	}

	var content json.RawMessage
	err = database.DB.QueryRow(`
		SELECT content FROM state_machine_versions
		WHERE id = $1 AND state_machine_id = $2
	`, versionID, smID).Scan(&content)
	if err == sql.ErrNoRows {
		c.JSON(http.StatusNotFound, gin.H{"error": "Version not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"id":      versionID,
		"content": content,
	})
}
