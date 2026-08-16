package config

import (
	"os"
	"testing"
)

func TestCloneIDs_DoesNotShareBackingArray(t *testing.T) {
	orig := []string{"sm-1", "sm-2"}
	cloned := CloneIDs(orig)
	cloned[0] = "x"
	if orig[0] != "sm-1" {
		t.Fatalf("orig[0]=%q, want sm-1", orig[0])
	}
}

func TestGetEnvInt_InvalidKeepsDefault(t *testing.T) {
	key := "FSM_TEST_EXPIRE_HOURS"
	t.Setenv(key, "not-a-number")
	got := getEnvInt(key, 24)
	if got != 24 {
		t.Fatalf("getEnvInt(%q)=%d, want default 24", os.Getenv(key), got)
	}
}

func TestParseExpireUnit_UnknownErrors(t *testing.T) {
	_, err := ParseExpireUnit("week")
	if err == nil {
		t.Fatal("unknown unit should return error")
	}
}

func TestUserName_NilIsEmpty(t *testing.T) {
	if UserName(nil) != "" {
		t.Fatal("nil name should be empty")
	}
}
