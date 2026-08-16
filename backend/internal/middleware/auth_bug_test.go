package middleware

import (
	"testing"
	"time"

	"github.com/fsm-designer/backend/internal/config"
	"github.com/google/uuid"
)

func TestGenerateToken_ExpireUsesHours(t *testing.T) {
	cfg := &config.Config{JWTSecret: "test-secret", JWTExpireHours: 1}
	_, exp, err := GenerateToken(cfg, uuid.New(), "alice")
	if err != nil {
		t.Fatalf("GenerateToken: %v", err)
	}
	delta := time.Until(exp)
	if delta < 50*time.Minute || delta > 70*time.Minute {
		t.Fatalf("expire in %v, want about 1 hour", delta)
	}
}
