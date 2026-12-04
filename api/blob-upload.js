// 브라우저가 큰 파일(PDF 등)을 Blob에 바로 올릴 수 있게 업로드 토큰을 발급한다.
// 함수로 직접 올리면 4.5MB 제한이 있어서 클라이언트 업로드 방식을 쓴다.
const { handleUpload } = require("@vercel/blob/client");

const MAX_BYTES = 200 * 1024 * 1024;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!process.env.BOARD_PASSWORD || clientPayload !== process.env.BOARD_PASSWORD) {
          throw new Error("비밀번호가 맞지 않아요.");
        }
        if (!pathname.startsWith("board/")) throw new Error("잘못된 경로예요.");
        return { addRandomSuffix: false, maximumSizeInBytes: MAX_BYTES };
      },
      onUploadCompleted: async () => {},
    });
    return res.status(200).json(json);
  } catch (e) {
    return res.status(400).json({ error: String(e.message || e) });
  }
};
