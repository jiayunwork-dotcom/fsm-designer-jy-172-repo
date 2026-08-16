package handlers

import (
	"net/http"

	"github.com/fsm-designer/backend/internal/database"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type FolderHandler struct{}

func NewFolderHandler() *FolderHandler {
	return &FolderHandler{}
}

type Folder struct {
	ID        uuid.UUID  `json:"id"`
	ParentID  *uuid.UUID `json:"parent_id,omitempty"`
	Name      string     `json:"name"`
	CreatedAt string     `json:"created_at"`
	UpdatedAt string     `json:"updated_at"`
}

type CreateFolderRequest struct {
	ParentID *uuid.UUID `json:"parent_id"`
	Name     string     `json:"name" binding:"required,max=100"`
}

func (h *FolderHandler) List(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	parentID := c.Query("parent_id")

	var rows interface{}
	var err error

	query := `SELECT id, parent_id, name, created_at, updated_at FROM folders WHERE user_id = $1`

	if parentID != "" {
		query += ` AND parent_id = $2`
		rows, err = database.DB.Query(query, userID, parentID)
	} else {
		query += ` AND parent_id IS NULL`
		rows, err = database.DB.Query(query, userID)
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.(interface{ Close() error }).Close()

	var folders []Folder
	for rows.(interface{ Next() bool }).Next() {
		var f Folder
		err := rows.(interface{ Scan(dest ...interface{}) error }).Scan(
			&f.ID, &f.ParentID, &f.Name, &f.CreatedAt, &f.UpdatedAt,
		)
		if err != nil {
			continue
		}
		folders = append(folders, f)
	}

	c.JSON(http.StatusOK, folders)
}

func (h *FolderHandler) Create(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)

	var req CreateFolderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var folder Folder
	err := database.DB.QueryRow(`
		INSERT INTO folders (user_id, parent_id, name) VALUES ($1, $2, $3)
		RETURNING id, parent_id, name, created_at, updated_at
	`, userID, req.ParentID, req.Name).Scan(
		&folder.ID, &folder.ParentID, &folder.Name, &folder.CreatedAt, &folder.UpdatedAt,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create folder"})
		return
	}

	c.JSON(http.StatusCreated, folder)
}

func (h *FolderHandler) Delete(c *gin.Context) {
	userID := c.MustGet("userID").(uuid.UUID)
	folderID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid ID"})
		return
	}

	_, err = database.DB.Exec(
		"DELETE FROM folders WHERE id = $1 AND user_id = $2",
		folderID, userID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete folder"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Folder deleted"})
}
