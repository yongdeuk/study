/**
 * 전자칠판 자료실 - Google Apps Script 백엔드
 * 폴더 주인 계정 권한으로 목록·폴더 만들기·업로드·삭제를 대신 한다. (방문자는 구글 로그인이 필요 없다)
 * 모든 요청은 비밀번호(BOARD_PASSWORD)가 있어야 한다.
 *
 * 설정: 프로젝트 설정 > 스크립트 속성에 BOARD_PASSWORD 추가
 * 배포: 배포 > 배포 관리 > 연필(편집) > 버전 '새 버전' > 배포  (주소는 그대로 유지된다)
 */
var FOLDER_ID = "10siMuUt2A-IUwKRYGxpwRq9sYAQYEAGn"; // 자료실 최상위 폴더

function doGet(e) {
  var p = e.parameter || {};
  try {
    needPw(p.pw);
    switch (p.action) {
      case "auth":  return json({ ok: true });
      case "list":  return json(listFolder(p.folder));
      case "mkdir": return json({ folder: makeFolder(p.parent, p.name) });
      case "init":  return json({ url: startUpload(p) });
      case "del":   return json(trash(p.id));
    }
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

// 자료실 폴더 밖은 건드리지 못하게 막는다.
function inside(id) {
  if (!id || id === FOLDER_ID) return true;
  var cur = DriveApp.getFolderById(id), guard = 0;
  while (guard++ < 30) {
    if (cur.getId() === FOLDER_ID) return true;
    var it = cur.getParents();
    if (!it.hasNext()) return false;
    cur = it.next();
  }
  return false;
}
function target(id) {
  id = id || FOLDER_ID;
  if (!inside(id)) throw new Error("자료실 밖의 폴더예요.");
  return id;
}

function listFolder(id) {
  id = target(id);
  var folder = DriveApp.getFolderById(id);

  var path = [], cur = folder;
  while (cur.getId() !== FOLDER_ID) {
    path.unshift({ id: cur.getId(), name: cur.getName() });
    cur = cur.getParents().next();
  }
  path.unshift({ id: FOLDER_ID, name: "자료실" });

  var folders = [], fi = folder.getFolders();
  while (fi.hasNext()) { var d = fi.next(); folders.push({ id: d.getId(), name: d.getName() }); }
  folders.sort(function (a, b) { return a.name.localeCompare(b.name, "ko"); });

  var files = [], it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    files.push({ id: f.getId(), name: f.getName(), size: f.getSize(), mime: f.getMimeType(), updated: f.getLastUpdated().toISOString() });
  }
  files.sort(function (a, b) { return a.updated < b.updated ? 1 : -1; });
  return { id: id, path: path, folders: folders, files: files };
}

function makeFolder(parent, name) {
  name = String(name || "").replace(/[\\/]/g, " ").trim();
  if (!name) throw new Error("폴더 이름을 입력해 주세요.");
  var f = DriveApp.getFolderById(target(parent)).createFolder(name);
  return { id: f.getId(), name: f.getName() };
}

function trash(id) {
  if (!id || id === FOLDER_ID) throw new Error("최상위 자료실은 삭제할 수 없어요.");
  if (!inside(id)) throw new Error("자료실 밖의 항목이에요.");
  try { DriveApp.getFolderById(id).setTrashed(true); }
  catch (e) { DriveApp.getFileById(id).setTrashed(true); }
  return { ok: true };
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
    payload: JSON.stringify({ name: p.name, parents: [target(p.parent)] }),
    muteHttpExceptions: true
  });
  var loc = res.getAllHeaders()["Location"] || res.getAllHeaders()["location"];
  if (!loc) throw new Error("업로드를 시작하지 못했어요: " + res.getContentText().slice(0, 200));
  return loc;
}
