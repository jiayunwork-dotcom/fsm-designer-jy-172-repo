package database

import (
	"database/sql"
	"fmt"
	"log"

	"github.com/fsm-designer/backend/internal/config"
	_ "github.com/lib/pq"
)

var DB *sql.DB

func Init(cfg *config.Config) error {
	connStr := fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		cfg.DBHost, cfg.DBPort, cfg.DBUser, cfg.DBPassword, cfg.DBName, cfg.DBSSLMode,
	)

	var err error
	DB, err = sql.Open("postgres", connStr)
	if err != nil {
		return fmt.Errorf("failed to open database: %w", err)
	}

	if err = DB.Ping(); err != nil {
		return fmt.Errorf("failed to ping database: %w", err)
	}

	DB.SetMaxOpenConns(25)
	DB.SetMaxIdleConns(5)

	log.Println("Database connection established")

	if err := runMigrations(); err != nil {
		return fmt.Errorf("failed to run migrations: %w", err)
	}

	return nil
}

func runMigrations() error {
	migrations := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			username VARCHAR(50) UNIQUE NOT NULL,
			email VARCHAR(255) UNIQUE NOT NULL,
			password_hash VARCHAR(255) NOT NULL,
			created_at TIMESTAMP NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP NOT NULL DEFAULT NOW()
		)`,

		`CREATE TABLE IF NOT EXISTS folders (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			parent_id UUID REFERENCES folders(id) ON DELETE CASCADE,
			name VARCHAR(100) NOT NULL,
			created_at TIMESTAMP NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
			UNIQUE(user_id, parent_id, name)
		)`,

		`CREATE TABLE IF NOT EXISTS state_machines (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
			name VARCHAR(255) NOT NULL,
			description TEXT,
			content JSONB NOT NULL DEFAULT '{}'::jsonb,
			thumbnail TEXT,
			is_public BOOLEAN NOT NULL DEFAULT false,
			created_at TIMESTAMP NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMP NOT NULL DEFAULT NOW()
		)`,

		`CREATE TABLE IF NOT EXISTS state_machine_versions (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			state_machine_id UUID NOT NULL REFERENCES state_machines(id) ON DELETE CASCADE,
			user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			version_tag VARCHAR(50),
			content JSONB NOT NULL,
			description TEXT,
			created_at TIMESTAMP NOT NULL DEFAULT NOW()
		)`,

		`CREATE TABLE IF NOT EXISTS collaborations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			state_machine_id UUID NOT NULL REFERENCES state_machines(id) ON DELETE CASCADE,
			user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			permission VARCHAR(20) NOT NULL CHECK (permission IN ('read', 'write', 'owner')),
			created_at TIMESTAMP NOT NULL DEFAULT NOW(),
			UNIQUE(state_machine_id, user_id)
		)`,

		`CREATE INDEX IF NOT EXISTS idx_state_machines_user_id ON state_machines(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_state_machines_folder_id ON state_machines(folder_id)`,
		`CREATE INDEX IF NOT EXISTS idx_state_machine_versions_sm_id ON state_machine_versions(state_machine_id)`,
		`CREATE INDEX IF NOT EXISTS idx_collaborations_sm_id ON collaborations(state_machine_id)`,
		`CREATE INDEX IF NOT EXISTS idx_collaborations_user_id ON collaborations(user_id)`,
	}

	for _, migration := range migrations {
		if _, err := DB.Exec(migration); err != nil {
			return fmt.Errorf("migration failed: %w", err)
		}
	}

	log.Println("Database migrations completed")
	return nil
}
