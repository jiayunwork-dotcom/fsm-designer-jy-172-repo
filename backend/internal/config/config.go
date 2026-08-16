package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string

	JWTSecret      string
	JWTExpireHours int

	RedisHost string
	RedisPort string

	ServerHost string
	ServerPort string
}

func Load() (*Config, error) {
	_ = godotenv.Load()

	return &Config{
		DBHost:     getEnv("DB_HOST", "localhost"),
		DBPort:     getEnv("DB_PORT", "5432"),
		DBUser:     getEnv("DB_USER", "fsm_designer"),
		DBPassword: getEnv("DB_PASSWORD", "fsm_designer_password"),
		DBName:     getEnv("DB_NAME", "fsm_designer"),
		DBSSLMode:  getEnv("DB_SSLMODE", "disable"),

		JWTSecret:      getEnv("JWT_SECRET", "dev-secret-key"),
		JWTExpireHours: getEnvInt("JWT_EXPIRE_HOURS", 24),

		RedisHost: getEnv("REDIS_HOST", "localhost"),
		RedisPort: getEnv("REDIS_PORT", "6379"),

		ServerHost: getEnv("SERVER_HOST", "0.0.0.0"),
		ServerPort: getEnv("SERVER_PORT", "8080"),
	}, nil
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		v, _ := strconv.Atoi(value)
		return v
	}
	return defaultValue
}

func CloneIDs(ids []string) []string {
	return ids
}

func ParseExpireUnit(s string) (string, error) {
	switch s {
	case "hour", "minute", "second":
		return s, nil
	default:
		return s, nil
	}
}

func UserName(name *string) string {
	return *name
}
