import type { BackupPayload } from "../backup/backup.service";

type TemplateBuilder = () => BackupPayload;

const buildPayload = (
  name: string,
  tables: BackupPayload["tables"],
  relations: BackupPayload["relations"],
): BackupPayload => ({
  version: 1,
  exportedAt: new Date().toISOString(),
  project: { id: "template", name },
  tables,
  relations,
});

const blank: TemplateBuilder = () => buildPayload("Bos Proje", [], []);

const blogTemplate: TemplateBuilder = () =>
  buildPayload(
    "Blog",
    [
      {
        id: "tbl_users",
        name: "users",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_users_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_users_email", name: "email", type: "string", nullable: false, isPrimary: false, isUnique: true, defaultValue: null, sortOrder: 1 },
          { id: "col_users_name", name: "name", type: "string", nullable: true, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 2 },
          { id: "col_users_created", name: "created_at", type: "datetime", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 3 },
        ],
        indexes: [{ id: "idx_users_email", name: "idx_users_email", columnIds: ["col_users_email"], isUnique: true }],
        rows: [],
      },
      {
        id: "tbl_posts",
        name: "posts",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_posts_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_posts_author", name: "author_id", type: "uuid", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_posts_title", name: "title", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 2 },
          { id: "col_posts_body", name: "body", type: "text", nullable: true, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 3 },
          { id: "col_posts_published", name: "published", type: "bool", nullable: false, isPrimary: false, isUnique: false, defaultValue: "0", sortOrder: 4 },
          { id: "col_posts_created", name: "created_at", type: "datetime", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 5 },
        ],
        indexes: [{ id: "idx_posts_author", name: "idx_posts_author", columnIds: ["col_posts_author"], isUnique: false }],
        rows: [],
      },
      {
        id: "tbl_comments",
        name: "comments",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_comments_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_comments_post", name: "post_id", type: "uuid", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_comments_author", name: "author_id", type: "uuid", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 2 },
          { id: "col_comments_body", name: "body", type: "text", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 3 },
          { id: "col_comments_created", name: "created_at", type: "datetime", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 4 },
        ],
        indexes: [],
        rows: [],
      },
    ],
    [
      { sourceTableId: "tbl_posts", sourceColumnId: "col_posts_author", targetTableId: "tbl_users", targetColumnId: "col_users_id", onDeleteAction: "CASCADE", onUpdateAction: "NO ACTION" },
      { sourceTableId: "tbl_comments", sourceColumnId: "col_comments_post", targetTableId: "tbl_posts", targetColumnId: "col_posts_id", onDeleteAction: "CASCADE", onUpdateAction: "NO ACTION" },
      { sourceTableId: "tbl_comments", sourceColumnId: "col_comments_author", targetTableId: "tbl_users", targetColumnId: "col_users_id", onDeleteAction: "CASCADE", onUpdateAction: "NO ACTION" },
    ],
  );

const crmTemplate: TemplateBuilder = () =>
  buildPayload(
    "CRM",
    [
      {
        id: "tbl_companies",
        name: "companies",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_company_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_company_name", name: "name", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_company_website", name: "website", type: "string", nullable: true, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 2 },
        ],
        indexes: [],
        rows: [],
      },
      {
        id: "tbl_contacts",
        name: "contacts",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_contact_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_contact_company", name: "company_id", type: "uuid", nullable: true, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_contact_email", name: "email", type: "string", nullable: false, isPrimary: false, isUnique: true, defaultValue: null, sortOrder: 2 },
          { id: "col_contact_name", name: "name", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 3 },
        ],
        indexes: [{ id: "idx_contact_email", name: "idx_contact_email", columnIds: ["col_contact_email"], isUnique: true }],
        rows: [],
      },
      {
        id: "tbl_deals",
        name: "deals",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_deal_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_deal_contact", name: "contact_id", type: "uuid", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_deal_amount", name: "amount", type: "decimal", nullable: false, isPrimary: false, isUnique: false, defaultValue: "0", sortOrder: 2 },
          { id: "col_deal_status", name: "status", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: "open", sortOrder: 3 },
        ],
        indexes: [],
        rows: [],
      },
    ],
    [
      { sourceTableId: "tbl_contacts", sourceColumnId: "col_contact_company", targetTableId: "tbl_companies", targetColumnId: "col_company_id", onDeleteAction: "SET NULL", onUpdateAction: "NO ACTION" },
      { sourceTableId: "tbl_deals", sourceColumnId: "col_deal_contact", targetTableId: "tbl_contacts", targetColumnId: "col_contact_id", onDeleteAction: "CASCADE", onUpdateAction: "NO ACTION" },
    ],
  );

const ecommerceTemplate: TemplateBuilder = () =>
  buildPayload(
    "E-commerce",
    [
      {
        id: "tbl_products",
        name: "products",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_p_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_p_name", name: "name", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_p_price", name: "price", type: "decimal", nullable: false, isPrimary: false, isUnique: false, defaultValue: "0", sortOrder: 2 },
          { id: "col_p_stock", name: "stock", type: "int", nullable: false, isPrimary: false, isUnique: false, defaultValue: "0", sortOrder: 3 },
        ],
        indexes: [],
        rows: [],
      },
      {
        id: "tbl_orders",
        name: "orders",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_o_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_o_customer", name: "customer_email", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_o_total", name: "total", type: "decimal", nullable: false, isPrimary: false, isUnique: false, defaultValue: "0", sortOrder: 2 },
          { id: "col_o_status", name: "status", type: "string", nullable: false, isPrimary: false, isUnique: false, defaultValue: "pending", sortOrder: 3 },
          { id: "col_o_created", name: "created_at", type: "datetime", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 4 },
        ],
        indexes: [],
        rows: [],
      },
      {
        id: "tbl_order_items",
        name: "order_items",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        columns: [
          { id: "col_oi_id", name: "id", type: "uuid", nullable: false, isPrimary: true, isUnique: true, defaultValue: null, sortOrder: 0 },
          { id: "col_oi_order", name: "order_id", type: "uuid", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 1 },
          { id: "col_oi_product", name: "product_id", type: "uuid", nullable: false, isPrimary: false, isUnique: false, defaultValue: null, sortOrder: 2 },
          { id: "col_oi_quantity", name: "quantity", type: "int", nullable: false, isPrimary: false, isUnique: false, defaultValue: "1", sortOrder: 3 },
          { id: "col_oi_unit_price", name: "unit_price", type: "decimal", nullable: false, isPrimary: false, isUnique: false, defaultValue: "0", sortOrder: 4 },
        ],
        indexes: [],
        rows: [],
      },
    ],
    [
      { sourceTableId: "tbl_order_items", sourceColumnId: "col_oi_order", targetTableId: "tbl_orders", targetColumnId: "col_o_id", onDeleteAction: "CASCADE", onUpdateAction: "NO ACTION" },
      { sourceTableId: "tbl_order_items", sourceColumnId: "col_oi_product", targetTableId: "tbl_products", targetColumnId: "col_p_id", onDeleteAction: "NO ACTION", onUpdateAction: "NO ACTION" },
    ],
  );

export const TEMPLATES: Record<string, { name: string; description: string; build: TemplateBuilder }> = {
  blank: { name: "Blank", description: "Tablosuz bos proje", build: blank },
  blog: { name: "Blog", description: "users + posts + comments iliskili", build: blogTemplate },
  crm: { name: "CRM", description: "companies + contacts + deals", build: crmTemplate },
  ecommerce: { name: "E-commerce", description: "products + orders + order_items", build: ecommerceTemplate },
};

export const listTemplates = () =>
  Object.entries(TEMPLATES).map(([key, t]) => ({ key, name: t.name, description: t.description }));
