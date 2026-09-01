import { beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { rm } from "node:fs/promises";
import path from "node:path";

const API_KEY = "test-key";

describe("Row ON DELETE (CASCADE / RESTRICT / SET NULL)", () => {
  let api: request.SuperTest<request.Test>;
  let token = "";
  let projectId = "";
  let usersTableId = "";
  let postsTableId = "";
  let commentsTableId = "";
  let usersIdCol = "";
  let postsIdCol = "";
  let postsAuthorCol = "";
  let commentsPostCol = "";

  const auth = (req: request.Test) =>
    req.set("x-api-key", API_KEY).set("authorization", `Bearer ${token}`);

  beforeAll(async () => {
    process.env.API_KEY = API_KEY;
    process.env.SQLITE_PATH = "./data/test-row-fk-delete.db";
    const dbPath = path.resolve(process.cwd(), process.env.SQLITE_PATH);
    await rm(dbPath, { force: true });
    const { createApp } = await import("../src/app");
    const app = await createApp();
    api = request(app);

    const reg = await api
      .post("/api/auth/register")
      .set("x-api-key", API_KEY)
      .send({ email: "row-fk@example.com", password: "row-fk-pass-123" });
    token = reg.body.data.token;

    const proj = await auth(api.post("/api/projects").send({ name: "Row FK" }));
    projectId = proj.body.data.id;

    usersTableId = (await auth(api.post(`/api/projects/${projectId}/tables`).send({ name: "users" })))
      .body.data.id;
    postsTableId = (await auth(api.post(`/api/projects/${projectId}/tables`).send({ name: "posts" })))
      .body.data.id;
    commentsTableId = (
      await auth(api.post(`/api/projects/${projectId}/tables`).send({ name: "comments" }))
    ).body.data.id;

    usersIdCol = (
      await auth(
        api
          .post(`/api/projects/${projectId}/tables/${usersTableId}/columns`)
          .send({ name: "id", type: "uuid", nullable: false, isPrimary: true }),
      )
    ).body.data.id;
    await auth(
      api
        .post(`/api/projects/${projectId}/tables/${usersTableId}/columns`)
        .send({ name: "email", type: "string", nullable: false }),
    );

    postsIdCol = (
      await auth(
        api
          .post(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
          .send({ name: "id", type: "uuid", nullable: false, isPrimary: true }),
      )
    ).body.data.id;
    postsAuthorCol = (
      await auth(
        api
          .post(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
          .send({ name: "author_id", type: "uuid", nullable: true }),
      )
    ).body.data.id;
    await auth(
      api
        .post(`/api/projects/${projectId}/tables/${postsTableId}/columns`)
        .send({ name: "title", type: "string", nullable: false }),
    );

    await auth(
      api
        .post(`/api/projects/${projectId}/tables/${commentsTableId}/columns`)
        .send({ name: "id", type: "uuid", nullable: false, isPrimary: true }),
    );
    commentsPostCol = (
      await auth(
        api
          .post(`/api/projects/${projectId}/tables/${commentsTableId}/columns`)
          .send({ name: "post_id", type: "uuid", nullable: false }),
      )
    ).body.data.id;
    expect(postsIdCol).toBeTruthy();
    expect(usersIdCol).toBeTruthy();
  });

  it("CASCADE deletes posts and nested comments", async () => {
    const relPosts = await auth(
      api.post(`/api/projects/${projectId}/tables/relations/all`).send({
        sourceTableId: postsTableId,
        sourceColumnId: postsAuthorCol,
        targetTableId: usersTableId,
        targetColumnId: usersIdCol,
        onDeleteAction: "CASCADE",
      }),
    );
    expect(relPosts.status).toBe(201);
    const relComments = await auth(
      api.post(`/api/projects/${projectId}/tables/relations/all`).send({
        sourceTableId: commentsTableId,
        sourceColumnId: commentsPostCol,
        targetTableId: postsTableId,
        targetColumnId: postsIdCol,
        onDeleteAction: "CASCADE",
      }),
    );
    expect(relComments.status).toBe(201);

    const user = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${usersTableId}/rows`)
        .send({ data: { email: "a@b.com" } }),
    );
    expect(user.status).toBe(201);
    const userId = user.body.data.id as string;

    const post = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${postsTableId}/rows`)
        .send({ data: { author_id: userId, title: "hello" } }),
    );
    expect(post.status).toBe(201);
    const postId = post.body.data.id as string;

    const comment = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${commentsTableId}/rows`)
        .send({ data: { post_id: postId } }),
    );
    expect(comment.status).toBe(201);

    const del = await auth(
      api.delete(`/api/projects/${projectId}/tables/${usersTableId}/rows/${userId}`),
    );
    expect(del.status).toBe(200);

    const posts = await auth(api.get(`/api/projects/${projectId}/tables/${postsTableId}/rows`));
    expect(posts.body.data).toHaveLength(0);
    const comments = await auth(
      api.get(`/api/projects/${projectId}/tables/${commentsTableId}/rows`),
    );
    expect(comments.body.data).toHaveLength(0);

    await auth(api.delete(`/api/projects/${projectId}/tables/relations/all/${relPosts.body.data.id}`));
    await auth(
      api.delete(`/api/projects/${projectId}/tables/relations/all/${relComments.body.data.id}`),
    );
  });

  it("RESTRICT blocks deleting a user that still has posts", async () => {
    const rel = await auth(
      api.post(`/api/projects/${projectId}/tables/relations/all`).send({
        sourceTableId: postsTableId,
        sourceColumnId: postsAuthorCol,
        targetTableId: usersTableId,
        targetColumnId: usersIdCol,
        onDeleteAction: "RESTRICT",
      }),
    );
    expect(rel.status).toBe(201);

    const user = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${usersTableId}/rows`)
        .send({ data: { email: "r@b.com" } }),
    );
    const userId = user.body.data.id as string;
    const post = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${postsTableId}/rows`)
        .send({ data: { author_id: userId, title: "kept" } }),
    );
    expect(post.status).toBe(201);

    const del = await auth(
      api.delete(`/api/projects/${projectId}/tables/${usersTableId}/rows/${userId}`),
    );
    expect(del.status).toBe(409);
    expect(del.body.error).toMatch(/Bagli kayitlar|posts\.author_id/);

    const still = await auth(api.get(`/api/projects/${projectId}/tables/${usersTableId}/rows/${userId}`));
    expect(still.status).toBe(200);

    await auth(api.delete(`/api/projects/${projectId}/tables/${postsTableId}/rows/${post.body.data.id}`));
    await auth(api.delete(`/api/projects/${projectId}/tables/${usersTableId}/rows/${userId}`));
    await auth(api.delete(`/api/projects/${projectId}/tables/relations/all/${rel.body.data.id}`));
  });

  it("SET NULL unlinks posts instead of deleting them", async () => {
    const rel = await auth(
      api.post(`/api/projects/${projectId}/tables/relations/all`).send({
        sourceTableId: postsTableId,
        sourceColumnId: postsAuthorCol,
        targetTableId: usersTableId,
        targetColumnId: usersIdCol,
        onDeleteAction: "SET NULL",
      }),
    );
    expect(rel.status).toBe(201);

    const user = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${usersTableId}/rows`)
        .send({ data: { email: "n@b.com" } }),
    );
    const userId = user.body.data.id as string;
    const post = await auth(
      api
        .post(`/api/projects/${projectId}/tables/${postsTableId}/rows`)
        .send({ data: { author_id: userId, title: "orphan" } }),
    );
    const postId = post.body.data.id as string;

    const del = await auth(
      api.delete(`/api/projects/${projectId}/tables/${usersTableId}/rows/${userId}`),
    );
    expect(del.status).toBe(200);

    const kept = await auth(
      api.get(`/api/projects/${projectId}/tables/${postsTableId}/rows/${postId}`),
    );
    expect(kept.status).toBe(200);
    expect(kept.body.data.data.author_id).toBeNull();
  });
});
