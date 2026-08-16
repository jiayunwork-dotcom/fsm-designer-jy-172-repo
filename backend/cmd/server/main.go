package main

import (
	"log"

	"github.com/fsm-designer/backend/internal/config"
	"github.com/fsm-designer/backend/internal/database"
	"github.com/fsm-designer/backend/internal/handlers"
	"github.com/fsm-designer/backend/internal/middleware"
	"github.com/gin-gonic/gin"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	if err := database.Init(cfg); err != nil {
		log.Fatalf("Failed to initialize database: %v", err)
	}

	r := gin.Default()
	r.Use(middleware.CORS())

	authHandler := handlers.NewAuthHandler(cfg)
	smHandler := handlers.NewStateMachineHandler()
	folderHandler := handlers.NewFolderHandler()
	shareHandler := handlers.NewShareHandler()

	auth := r.Group("/api/auth")
	{
		auth.POST("/register", authHandler.Register)
		auth.POST("/login", authHandler.Login)
		auth.GET("/me", middleware.AuthMiddleware(cfg), authHandler.Me)
	}

	api := r.Group("/api")
	api.Use(middleware.AuthMiddleware(cfg))
	{
		folders := api.Group("/folders")
		{
			folders.GET("", folderHandler.List)
			folders.POST("", folderHandler.Create)
			folders.DELETE("/:id", folderHandler.Delete)
		}

		stateMachines := api.Group("/state-machines")
		{
			stateMachines.GET("", smHandler.List)
			stateMachines.POST("", smHandler.Create)
			stateMachines.GET("/:id", smHandler.Get)
			stateMachines.PUT("/:id", smHandler.Update)
			stateMachines.DELETE("/:id", smHandler.Delete)
			stateMachines.POST("/:id/versions", smHandler.CreateVersion)
			stateMachines.GET("/:id/versions", smHandler.ListVersions)
			stateMachines.GET("/:id/versions/:versionId", smHandler.GetVersion)

			share := stateMachines.Group("/:id/share")
			{
				share.GET("", shareHandler.List)
				share.POST("", shareHandler.Add)
				share.DELETE("/:userId", shareHandler.Remove)
				share.PUT("/:userId", shareHandler.UpdatePermission)
			}
		}
	}

	ws := r.Group("/ws")
	ws.Use(middleware.AuthMiddleware(cfg))
	{
		ws.GET("/:id", smHandler.WebSocket)
	}

	addr := cfg.ServerHost + ":" + cfg.ServerPort
	log.Printf("Server starting on %s", addr)
	if err := r.Run(addr); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
