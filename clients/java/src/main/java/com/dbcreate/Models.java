package com.dbcreate;

import com.google.gson.annotations.SerializedName;
import java.util.List;
import java.util.Map;

public class Models {
  public static class ErrorCode {
    public static final String VALIDATION = "ERR_VALIDATION";
    public static final String NOT_FOUND = "ERR_NOT_FOUND";
    public static final String CONFLICT = "ERR_CONFLICT";
    public static final String UNAUTHORIZED = "ERR_UNAUTHORIZED";
    public static final String FORBIDDEN = "ERR_FORBIDDEN";
    public static final String RATE_LIMIT = "ERR_RATE_LIMIT";
    public static final String INTERNAL = "ERR_INTERNAL";
    public static final String TOKEN_EXPIRED = "ERR_TOKEN_EXPIRED";
    public static final String UNSUPPORTED = "ERR_UNSUPPORTED";
  }

  public static class Project {
    public String id;
    public String name;
    public String userId;
    public String createdAt;
    public String updatedAt;
  }

  public static class Table {
    public String id;
    public String projectId;
    public String name;
    public String createdAt;
    public String updatedAt;
  }

  public static class Column {
    public String id;
    public String name;
    public String type;
    public boolean nullable;
    @SerializedName("isPrimary") public boolean primary;
    @SerializedName("isUnique") public boolean unique;
    public String defaultValue;
    public int sortOrder;
  }

  public static class Row {
    public String id;
    public String projectId;
    public String tableId;
    public Map<String, Object> data;
    public String createdAt;
    public String updatedAt;
  }

  public static class PaginatedResult {
    public List<Row> rows;
    public Integer total;
    public String nextCursor;
  }

  public static class User {
    public String id;
    public String email;
  }

  public static class AuthResult {
    public User user;
    public String token;
    public String expiresAt;
  }

  public static class ApiError {
    public boolean ok;
    public String error;
    public String code;
  }

  public static class HealthResult {
    public boolean ok;
    public String db;
  }
}
