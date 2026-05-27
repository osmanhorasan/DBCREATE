package dbcreate

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

const (
	ErrValidation  = "ERR_VALIDATION"
	ErrNotFound    = "ERR_NOT_FOUND"
	ErrConflict    = "ERR_CONFLICT"
	ErrUnauthorized = "ERR_UNAUTHORIZED"
	ErrForbidden   = "ERR_FORBIDDEN"
	ErrRateLimit   = "ERR_RATE_LIMIT"
	ErrInternal    = "ERR_INTERNAL"
	ErrTokenExpired = "ERR_TOKEN_EXPIRED"
	ErrUnsupported = "ERR_UNSUPPORTED"
)

type ApiError struct {
	Status  int
	Message string
	Code    string
}

func (e *ApiError) Error() string {
	if e.Code != "" {
		return fmt.Sprintf("api error %d [%s]: %s", e.Status, e.Code, e.Message)
	}
	return fmt.Sprintf("api error %d: %s", e.Status, e.Message)
}

type Client struct {
	baseURL    string
	apiKey     string
	apiVersion string
	http       *http.Client
}

func New(baseURL, apiKey string) *Client {
	if baseURL == "" {
		baseURL = "http://127.0.0.1:3000"
	}
	return &Client{
		baseURL: baseURL,
		apiKey:  apiKey,
		http:    &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *Client) SetAPIVersion(v string) { c.apiVersion = v }

func (c *Client) do(method, path string, body, out any) error {
	var reqBody io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal body: %w", err)
		}
		reqBody = bytes.NewReader(b)
	}

	req, err := http.NewRequest(method, c.baseURL+path, reqBody)
	if err != nil {
		return fmt.Errorf("new request: %w", err)
	}
	if c.apiKey != "" {
		req.Header.Set("x-api-key", c.apiKey)
	}
	if c.apiVersion != "" {
		req.Header.Set("X-API-Version", c.apiVersion)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("do request: %w", err)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return fmt.Errorf("read body: %w", err)
	}

	if resp.StatusCode >= 400 {
		var apiErr struct {
			Ok    bool   `json:"ok"`
			Error string `json:"error"`
			Code  string `json:"code"`
		}
		if json.Unmarshal(raw, &apiErr) == nil && apiErr.Error != "" {
			return &ApiError{Status: resp.StatusCode, Message: apiErr.Error, Code: apiErr.Code}
		}
		return &ApiError{Status: resp.StatusCode, Message: string(raw)}
	}

	if out != nil {
		if err := json.Unmarshal(raw, out); err != nil {
			return fmt.Errorf("unmarshal response: %w", err)
		}
	}
	return nil
}

func (c *Client) doQuery(method, path string, params url.Values, out any) error {
	if len(params) > 0 {
		path += "?" + params.Encode()
	}
	return c.do(method, path, nil, out)
}

// Auth

type User struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

type AuthResult struct {
	User      User   `json:"user"`
	Token     string `json:"token"`
	ExpiresAt string `json:"expiresAt"`
}

func (c *Client) Register(email, password string) (*AuthResult, error) {
	var out AuthResult
	err := c.do("POST", "/api/auth/register", map[string]string{"email": email, "password": password}, &out)
	return &out, err
}

func (c *Client) Login(email, password string) (*AuthResult, error) {
	var out AuthResult
	err := c.do("POST", "/api/auth/login", map[string]string{"email": email, "password": password}, &out)
	return &out, err
}

func (c *Client) Me() (*User, error) {
	var out User
	err := c.do("GET", "/api/auth/me", nil, &out)
	return &out, err
}

// Projects

type Project struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	UserID    string `json:"user_id"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

func (c *Client) ListProjects() ([]Project, error) {
	var out []Project
	err := c.do("GET", "/api/projects", nil, &out)
	return out, err
}

func (c *Client) CreateProject(name string) (*Project, error) {
	var out Project
	err := c.do("POST", "/api/projects", map[string]string{"name": name}, &out)
	return &out, err
}

func (c *Client) GetProject(id string) (*Project, error) {
	var out Project
	err := c.do("GET", fmt.Sprintf("/api/projects/%s", id), nil, &out)
	return &out, err
}

func (c *Client) DeleteProject(id string) error {
	return c.do("DELETE", fmt.Sprintf("/api/projects/%s", id), nil, nil)
}

// Tables

type Table struct {
	ID        string `json:"id"`
	ProjectID string `json:"projectId"`
	Name      string `json:"name"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

func (c *Client) ListTables(projectID string) ([]Table, error) {
	var out []Table
	err := c.do("GET", fmt.Sprintf("/api/projects/%s/tables", projectID), nil, &out)
	return out, err
}

func (c *Client) CreateTable(projectID, name string) (*Table, error) {
	var out Table
	err := c.do("POST", fmt.Sprintf("/api/projects/%s/tables", projectID), map[string]string{"name": name}, &out)
	return &out, err
}

func (c *Client) GetTable(projectID, tableID string) (*Table, error) {
	var out Table
	err := c.do("GET", fmt.Sprintf("/api/projects/%s/tables/%s", projectID, tableID), nil, &out)
	return &out, err
}

// Columns

type Column struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Type         string `json:"type"`
	Nullable     bool   `json:"nullable"`
	IsPrimary    bool   `json:"isPrimary"`
	IsUnique     bool   `json:"isUnique"`
	DefaultValue string `json:"defaultValue"`
	SortOrder    int    `json:"sortOrder"`
}

func (c *Client) ListColumns(projectID, tableID string) ([]Column, error) {
	var out []Column
	err := c.do("GET", fmt.Sprintf("/api/projects/%s/tables/%s/columns", projectID, tableID), nil, &out)
	return out, err
}

func (c *Client) CreateColumn(projectID, tableID, name, colType string) (*Column, error) {
	var out Column
	err := c.do("POST", fmt.Sprintf("/api/projects/%s/tables/%s/columns", projectID, tableID),
		map[string]string{"name": name, "type": colType}, &out)
	return &out, err
}

// Rows

type Row struct {
	ID        string                 `json:"id"`
	ProjectID string                 `json:"projectId"`
	TableID   string                 `json:"tableId"`
	Data      map[string]any         `json:"data"`
	CreatedAt string                 `json:"createdAt"`
	UpdatedAt string                 `json:"updatedAt"`
}

type PaginatedRows struct {
	Rows       []Row   `json:"rows"`
	Total      *int    `json:"total"`
	NextCursor *string `json:"nextCursor"`
}

func (c *Client) ListRows(projectID, tableID string, params url.Values) (*PaginatedRows, error) {
	var out PaginatedRows
	err := c.doQuery("GET", fmt.Sprintf("/api/projects/%s/tables/%s/rows", projectID, tableID), params, &out)
	return &out, err
}

func (c *Client) InsertRow(projectID, tableID string, data map[string]any) (*Row, error) {
	var out Row
	err := c.do("POST", fmt.Sprintf("/api/projects/%s/tables/%s/rows", projectID, tableID), data, &out)
	return &out, err
}

func (c *Client) GetRow(projectID, tableID, rowID string) (*Row, error) {
	var out Row
	err := c.do("GET", fmt.Sprintf("/api/projects/%s/tables/%s/rows/%s", projectID, tableID, rowID), nil, &out)
	return &out, err
}

func (c *Client) UpdateRow(projectID, tableID, rowID string, data map[string]any) (*Row, error) {
	var out Row
	err := c.do("PATCH", fmt.Sprintf("/api/projects/%s/tables/%s/rows/%s", projectID, tableID, rowID), data, &out)
	return &out, err
}

func (c *Client) DeleteRow(projectID, tableID, rowID string) error {
	return c.do("DELETE", fmt.Sprintf("/api/projects/%s/tables/%s/rows/%s", projectID, tableID, rowID), nil, nil)
}

func (c *Client) SearchRows(projectID, tableID string, body map[string]any) (*PaginatedRows, error) {
	var out PaginatedRows
	err := c.do("POST", fmt.Sprintf("/api/projects/%s/tables/%s/rows/search", projectID, tableID), body, &out)
	return &out, err
}

// Export

func (c *Client) ExportSQL(projectID string, params url.Values) (string, error) {
	return c.rawGet(fmt.Sprintf("/api/projects/%s/export/sql", projectID), params)
}

func (c *Client) ExportJSON(projectID string) (any, error) {
	var out any
	err := c.do("GET", fmt.Sprintf("/api/projects/%s/export/json", projectID), nil, &out)
	return out, err
}

func (c *Client) rawGet(path string, params url.Values) (string, error) {
	if len(params) > 0 {
		path += "?" + params.Encode()
	}
	req, err := http.NewRequest("GET", c.baseURL+path, nil)
	if err != nil {
		return "", err
	}
	if c.apiKey != "" {
		req.Header.Set("x-api-key", c.apiKey)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	b, err := io.ReadAll(resp.Body)
	return string(b), err
}

// Snapshot

func (c *Client) CreateSnapshot(projectID string) (map[string]any, error) {
	var out map[string]any
	err := c.do("POST", fmt.Sprintf("/api/projects/%s/snapshots", projectID), nil, &out)
	return out, err
}

func (c *Client) RestoreSnapshot(projectID, snapshotID string) (map[string]any, error) {
	var out map[string]any
	err := c.do("POST", fmt.Sprintf("/api/projects/%s/snapshots/%s/restore", projectID, snapshotID), nil, &out)
	return out, err
}

// Health

func (c *Client) Health() (map[string]any, error) {
	var out map[string]any
	err := c.do("GET", "/health", nil, &out)
	return out, err
}
