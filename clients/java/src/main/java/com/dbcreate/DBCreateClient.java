package com.dbcreate;

import com.dbcreate.Models.*;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import com.google.gson.Gson;
import com.google.gson.reflect.TypeToken;
import java.lang.reflect.Type;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

public class DBCreateClient {
  private final String baseUrl;
  private final String apiKey;
  private final String apiVersion;
  private final OkHttpClient http;
  private final Gson gson = new Gson();

  public DBCreateClient(String baseUrl, String apiKey) {
    this(baseUrl, apiKey, null);
  }

  public DBCreateClient(String baseUrl, String apiKey, String apiVersion) {
    this.baseUrl = baseUrl != null ? baseUrl.replaceAll("/$", "") : "http://127.0.0.1:3000";
    this.apiKey = apiKey;
    this.apiVersion = apiVersion;
    this.http = new OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build();
  }

  private String doRequest(String method, String path, String body) {
    try {
      Request.Builder builder = new Request.Builder()
          .url(baseUrl + path)
          .method(method, body != null ? okhttp3.RequestBody.create(body, okhttp3.MediaType.parse("application/json")) : null);
      if (apiKey != null && !apiKey.isEmpty()) {
        builder.addHeader("x-api-key", apiKey);
      }
      if (apiVersion != null && !apiVersion.isEmpty()) {
        builder.addHeader("X-API-Version", apiVersion);
      }
      try (Response resp = http.newCall(builder.build()).execute()) {
        String raw = resp.body() != null ? resp.body().string() : "";
        if (!resp.isSuccessful()) {
          ApiError err = gson.fromJson(raw, ApiError.class);
          String msg = err != null && err.error != null ? err.error : raw;
          String code = err != null ? err.code : null;
          String full = code != null ? "[" + code + "] " + msg : msg;
          throw new RuntimeException("API error " + resp.code() + ": " + full);
        }
        return raw;
      }
    } catch (RuntimeException e) {
      throw e;
    } catch (Exception e) {
      throw new RuntimeException("Request failed: " + e.getMessage(), e);
    }
  }

  private <T> T get(String path, Type type) {
    return gson.fromJson(doRequest("GET", path, null), type);
  }

  private <T> T post(String path, Object body, Type type) {
    return gson.fromJson(doRequest("POST", path, gson.toJson(body)), type);
  }

  private <T> T patch(String path, Object body, Type type) {
    return gson.fromJson(doRequest("PATCH", path, gson.toJson(body)), type);
  }

  private void delete(String path) {
    doRequest("DELETE", path, null);
  }

  // Auth
  public AuthResult register(String email, String password) {
    return post("/api/auth/register", Map.of("email", email, "password", password), AuthResult.class);
  }

  public AuthResult login(String email, String password) {
    return post("/api/auth/login", Map.of("email", email, "password", password), AuthResult.class);
  }

  public User me() {
    return get("/api/auth/me", User.class);
  }

  // Projects
  public List<Project> listProjects() {
    Type t = new TypeToken<List<Project>>() {}.getType();
    return get("/api/projects", t);
  }

  public Project createProject(String name) {
    return post("/api/projects", Map.of("name", name), Project.class);
  }

  public Project getProject(String projectId) {
    return get("/api/projects/" + projectId, Project.class);
  }

  public void deleteProject(String projectId) {
    delete("/api/projects/" + projectId);
  }

  // Tables
  public List<Table> listTables(String projectId) {
    Type t = new TypeToken<List<Table>>() {}.getType();
    return get("/api/projects/" + projectId + "/tables", t);
  }

  public Table createTable(String projectId, String name) {
    return post("/api/projects/" + projectId + "/tables", Map.of("name", name), Table.class);
  }

  // Columns
  public List<Column> listColumns(String projectId, String tableId) {
    Type t = new TypeToken<List<Column>>() {}.getType();
    return get("/api/projects/" + projectId + "/tables/" + tableId + "/columns", t);
  }

  public Column createColumn(String projectId, String tableId, String name, String type) {
    return post("/api/projects/" + projectId + "/tables/" + tableId + "/columns",
        Map.of("name", name, "type", type), Column.class);
  }

  // Rows
  public PaginatedResult listRows(String projectId, String tableId, Map<String, String> params) {
    StringBuilder q = new StringBuilder();
    if (params != null) params.forEach((k, v) -> q.append(q.length() == 0 ? "?" : "&").append(k).append("=").append(v));
    Type t = new TypeToken<PaginatedResult>() {}.getType();
    return get("/api/projects/" + projectId + "/tables/" + tableId + "/rows" + q, t);
  }

  public Row insertRow(String projectId, String tableId, Map<String, Object> data) {
    return post("/api/projects/" + projectId + "/tables/" + tableId + "/rows", data, Row.class);
  }

  public Row getRow(String projectId, String tableId, String rowId) {
    return get("/api/projects/" + projectId + "/tables/" + tableId + "/rows/" + rowId, Row.class);
  }

  public Row updateRow(String projectId, String tableId, String rowId, Map<String, Object> data) {
    return patch("/api/projects/" + projectId + "/tables/" + tableId + "/rows/" + rowId, data, Row.class);
  }

  public void deleteRow(String projectId, String tableId, String rowId) {
    delete("/api/projects/" + projectId + "/tables/" + tableId + "/rows/" + rowId);
  }

  public PaginatedResult searchRows(String projectId, String tableId, Map<String, Object> body) {
    return post("/api/projects/" + projectId + "/tables/" + tableId + "/rows/search", body, PaginatedResult.class);
  }

  // Health
  public HealthResult health() {
    return get("/health", HealthResult.class);
  }
}
