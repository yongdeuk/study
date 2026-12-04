/**
 * 전자칠판 자료실 - Google Apps Script 백엔드
 * 폴더 주인 계정 권한으로 목록 조회·업로드·삭제를 대신 해 준다. (방문자는 구글 로그인이 필요 없다)
 *
 * 설정: 스크립트 속성(프로젝트 설정 > 스크립트 속성)에 BOARD_PASSWORD 를 추가한다. 업로드·삭제할 때만 쓰는 비밀번호다.
 * 배포: 배포 > 새 배포 > 유형 '웹 앱' > 실행 계정 '나', 액세스 권한 '모든 사용자'
 */
var FOLDER_ID = "10siMuUt2A-IUwKRYGxpwRq9sYAQYEAGn";

function doGet(e) {
  var p = e.parameter || {};
  try {
    if (p.action === "list") return json({ files: listFiles() });
    if (p.action === "init") { needPw(p.pw); return json({ url: startUpload(p) }); }
    if (p.action === "del") { needPw(p.pw); DriveApp.getFileById(p.id).setTrashed(true); return json({ ok: true }); }
    return json({ error: "unknown action" });
  } catch (err) {
    return json({ error: String(err.message || err) });
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function needPw(pw) {
  var real = PropertiesService.getScriptProperties().getProperty("BOARD_PASSWORD");
  if (!real || pw !== real) throw new Error("비밀번호가 맞지 않아요.");
}

function listFiles() {
  var out = [], it = DriveApp.getFolderById(FOLDER_ID).getFiles();
  while (it.hasNext()) {
    var f = it.next();
    out.push({ id: f.getId(), name: f.getName(), size: f.getSize(), mime: f.getMimeType(), updated: f.getLastUpdated().toISOString() });
  }
  out.sort(function (a, b) { return a.updated < b.updated ? 1 : -1; });
  return out;
}

// 큰 파일은 브라우저가 구글에 바로 올리도록 '이어 올리기' 주소만 만들어서 돌려준다.
function startUpload(p) {
  var res = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable", {
    method: "post",
    contentType: "application/json; charset=UTF-8",
    headers: {
      Authorization: "Bearer " + ScriptApp.getOAuthToken(),
      Origin: p.origin || "",
      "X-Upload-Content-Type": p.mime || "application/octet-stream",
      "X-Upload-Content-Length": String(p.size || 0)
    },
    payload: JSON.stringify({ name: p.name, parents: [FOLDER_ID] }),
    muteHttpExceptions: true
  });
  var loc = res.getAllHeaders()["Location"] || res.getAllHeaders()["location"];
  if (!loc) throw new Error("업로드를 시작하지 못했어요: " + res.getContentText().slice(0, 200));
  return loc;
}
