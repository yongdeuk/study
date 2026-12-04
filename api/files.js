// 전자칠판 자료 목록(GET)과 삭제(DELETE). 삭제는 비밀번호가 필요하다.
// 환경변수: BLOB_READ_WRITE_TOKEN (Vercel Blob 연결 시 자동), BOARD_PASSWORD (직접 설정)
const { list, del } = require("@vercel/blob");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") {
      const { blobs } = await list({ prefix: "board/", limit: 500 });
      const files = blobs
        .map((b) => ({
          url: b.url,
          name: decodeURIComponent(b.pathname.replace(/^board\/[^/]+\//, "")),
          size: b.size,
          uploadedAt: b.uploadedAt,
        }))
        .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
      return res.status(200).json({ files });
    }
    if (req.method === "DELETE") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      if (!process.env.BOARD_PASSWORD || body.password !== process.env.BOARD_PASSWORD) {
        return res.status(401).json({ error: "비밀번호가 맞지 않아요." });
      }
      if (!body.url || !body.url.includes("/board/")) {
        return res.status(400).json({ error: "잘못된 요청이에요." });
      }
      await del(body.url);
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, DELETE");
    return res.status(405).end();
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
};
