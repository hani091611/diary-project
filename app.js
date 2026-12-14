require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const Diary = require("./models/Diary");
const Settings = require("./models/Settings");

const app = express();

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

// MongoDB 연결
let connectionPromise = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose.connect(process.env.MONGODB_URI, {
      dbName: "diaryDB",
    });
  }

  try {
    await connectionPromise;
  } finally {
    connectionPromise = null;
  }
}

// 프로필과 폴더 설정 가져오기
// 설정이 아직 없으면 기본 설정을 만듭니다.
async function getSettings() {
  return Settings.findOneAndUpdate(
    { _id: "main" },
    {
      $setOnInsert: {
        profileName: "나의 페이지",
        profileIntro: "오늘도 반가워요!",
        folders: [],
      },
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: false,
    }
  );
}

// 사용할 수 있는 폴더인지 확인
async function isValidFolder(folder) {
  if (folder === "미분류") {
    return true;
  }

  const settings = await getSettings();
  return settings.folders.includes(folder);
}
// 첨부파일 검사 및 변환
function parseAttachment(attachment) {
  // 첨부파일이 없는 경우
  if (!attachment) {
    return { file: null };
  }

  if (
    typeof attachment.name !== "string" ||
    typeof attachment.data !== "string"
  ) {
    return { error: "올바른 파일 정보가 아닙니다." };
  }

  const maxFileSize = 1024 * 1024;

  // 1MB 파일이 Base64로 변환됐을 때의 최대 길이
  const maxEncodedLength = Math.ceil(maxFileSize / 3) * 4;

  if (
    !attachment.data ||
    attachment.data.length > maxEncodedLength
  ) {
    return { error: "파일은 1MB 이하로 선택해주세요." };
  }

  const base64Pattern =
    /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

  if (!base64Pattern.test(attachment.data)) {
    return { error: "파일 데이터를 읽을 수 없습니다." };
  }

  const fileData = Buffer.from(attachment.data, "base64");

  if (fileData.length === 0 || fileData.length > maxFileSize) {
    return { error: "파일은 1MB 이하로 선택해주세요." };
  }

  // 파일 이름에 들어갈 수 없는 문자를 정리합니다.
  const fileName = attachment.name
    .replace(/[\/\\\x00-\x1f\x7f]/g, "_")
    .trim()
    .slice(0, 150);

  if (!fileName) {
    return { error: "파일 이름을 확인해주세요." };
  }

  return {
    file: {
      fileName,
      fileSize: fileData.length,
      fileData,
    },
  };
}
// 서버 상태 확인
app.get("/api/health", (req, res) => {
  res.json({ message: "일기장 서버가 실행 중입니다!" });
});

// 프로필과 폴더 정보 조회
app.get("/api/settings", async (req, res) => {
  try {
    await connectDB();

    const settings = await getSettings();
    res.json(settings);
  } catch (error) {
    console.error("설정 조회 실패:", error.name);
    res.status(500).json({ message: "설정을 불러오지 못했습니다." });
  }
});

// 프로필 수정
app.put("/api/profile", async (req, res) => {
  try {
    const { profileName, profileIntro } = req.body || {};

    if (
      typeof profileName !== "string" ||
      typeof profileIntro !== "string" ||
      !profileName.trim() ||
      profileName.trim().length > 20 ||
      profileIntro.trim().length > 50
    ) {
      return res.status(400).json({
        message: "이름은 1~20자, 소개는 50자 이내로 입력해주세요.",
      });
    }

    await connectDB();
    await getSettings();

    const settings = await Settings.findByIdAndUpdate(
      "main",
      {
        profileName: profileName.trim(),
        profileIntro: profileIntro.trim(),
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    res.json(settings);
  } catch (error) {
    console.error("프로필 수정 실패:", error.name);
    res.status(500).json({ message: "프로필을 저장하지 못했습니다." });
  }
});

// 폴더 추가
app.post("/api/folders", async (req, res) => {
  try {
    const { name } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 20
    ) {
      return res.status(400).json({
        message: "폴더 이름은 1~20자로 입력해주세요.",
      });
    }

    const folderName = name.trim();

    if (folderName === "미분류" || folderName === "전체") {
      return res.status(400).json({
        message: "사용할 수 없는 폴더 이름입니다.",
      });
    }

    await connectDB();
    await getSettings();

    const settings = await Settings.findByIdAndUpdate(
      "main",
      {
        $addToSet: {
          folders: folderName,
        },
      },
      {
        returnDocument: "after",
      }
    );

    res.json(settings);
  } catch (error) {
    console.error("폴더 생성 실패:", error.name);
    res.status(500).json({ message: "폴더를 만들지 못했습니다." });
  }
});
// 폴더 이름 수정 또는 삭제
app.post("/api/folders/manage", async (req, res) => {
  try {
    const { action, oldName, newName } = req.body || {};

    // 수정 또는 삭제 요청인지 확인
    if (action !== "rename" && action !== "delete") {
      return res.status(400).json({
        message: "올바른 폴더 작업이 아닙니다.",
      });
    }

    // 기존 폴더 이름 확인
    if (
      typeof oldName !== "string" ||
      !oldName.trim() ||
      oldName === "미분류" ||
      oldName === "전체"
    ) {
      return res.status(400).json({
        message: "수정하거나 삭제할 수 없는 폴더입니다.",
      });
    }

    let nextName = "";

    if (action === "rename") {
      if (typeof newName !== "string") {
        return res.status(400).json({
          message: "새 폴더 이름을 입력해주세요.",
        });
      }

      nextName = newName.trim();

      if (
        !nextName ||
        nextName.length > 20 ||
        nextName === "미분류" ||
        nextName === "전체"
      ) {
        return res.status(400).json({
          message:
            "폴더 이름은 1~20자로 입력하고, '미분류'와 '전체'는 사용할 수 없습니다.",
        });
      }
    }

    await connectDB();
    await getSettings();

    // 폴더와 일기 정보를 하나의 작업으로 변경합니다.
    const result = await mongoose.connection.transaction(
      async (session) => {
        const settings = await Settings.findById("main")
          .session(session);

        if (!settings || !settings.folders.includes(oldName)) {
          const error = new Error("존재하지 않는 폴더입니다.");
          error.statusCode = 404;
          throw error;
        }

        if (action === "rename") {
          if (
            nextName !== oldName &&
            settings.folders.includes(nextName)
          ) {
            const error = new Error("이미 사용 중인 폴더 이름입니다.");
            error.statusCode = 400;
            throw error;
          }

          settings.folders = settings.folders.map((folder) => {
            return folder === oldName ? nextName : folder;
          });
        } else {
          settings.folders = settings.folders.filter((folder) => {
            return folder !== oldName;
          });
        }

        await settings.save({ session });

        // 폴더 이름 변경 시 새 이름으로,
        // 폴더 삭제 시 미분류로 일기를 이동합니다.
        await Diary.updateMany(
          { folder: oldName },
          {
            $set: {
              folder: action === "rename" ? nextName : "미분류",
            },
          },
          {
            session,
            timestamps: false,
          }
        );

        return {
          folders: settings.folders,
        };
      }
    );

    res.json(result);
  } catch (error) {
    console.error("폴더 관리 실패:", error.name);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    res.status(500).json({
      message: "폴더를 변경하지 못했습니다.",
    });
  }
});
// 일기 목록 조회
app.get("/api/diaries", async (req, res) => {
  try {
    await connectDB();

    const diaries = await Diary.find().sort({ createdAt: -1 });

    res.json(diaries);
  } catch (error) {
    console.error("일기 조회 실패:", error.name);
    // 데이터베이스 연결 문제 진단
const errorText = String(error.message || "");

console.log(
  "DB 환경 변수:",
  process.env.MONGODB_URI ? "설정됨" : "없음"
);

let errorType = "기타 오류";

if (/buffering timed out/i.test(errorText)) {
  errorType = "데이터베이스 연결 대기 시간 초과";
} else if (/uri.*must be a string/i.test(errorText)) {
  errorType = "데이터베이스 주소가 전달되지 않음";
} else if (/authentication failed|bad auth/i.test(errorText)) {
  errorType = "데이터베이스 인증 실패";
} else if (/timed out|server selection/i.test(errorText)) {
  errorType = "데이터베이스 연결 시간 초과";
} else if (error.name === "MongoParseError") {
  errorType = "데이터베이스 주소 형식 오류";
}

console.log("DB 오류 유형:", errorType);
    res.status(500).json({ message: "일기를 불러오지 못했습니다." });
  }
});

// 일기 작성
app.post("/api/diaries", async (req, res) => {
  try {
    const { title, content, folder = "미분류" } = req.body || {};

    if (
      typeof title !== "string" ||
      typeof content !== "string" ||
      !title.trim() ||
      !content.trim()
    ) {
      return res.status(400).json({
        message: "제목과 내용을 모두 입력해주세요.",
      });
    }

    if (typeof folder !== "string") {
      return res.status(400).json({
        message: "폴더를 확인해주세요.",
      });
    }

    await connectDB();

    if (!(await isValidFolder(folder))) {
      return res.status(400).json({
        message: "존재하지 않는 폴더입니다.",
      });
    }

    const parsed = parseAttachment(req.body.attachment);

if (parsed.error) {
  return res.status(400).json({
    message: parsed.error,
  });
}

const diary = await Diary.create({
  title: title.trim(),
  content: content.trim(),
  folder,
  ...(parsed.file || {}),
});

// 파일 내용은 작성 응답에 포함하지 않습니다.
const result = diary.toObject();
delete result.fileData;

res.status(201).json(result);
  } catch (error) {
    console.error("일기 저장 실패:", error.name);
    res.status(500).json({ message: "일기를 저장하지 못했습니다." });
  }
});

// 일기 수정
app.put("/api/diaries/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, folder } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "잘못된 일기 ID입니다.",
      });
    }

    if (
      typeof title !== "string" ||
      typeof content !== "string" ||
      !title.trim() ||
      !content.trim()
    ) {
      return res.status(400).json({
        message: "제목과 내용을 모두 입력해주세요.",
      });
    }

    await connectDB();

    const update = {
      title: title.trim(),
      content: content.trim(),
    };

    // 폴더를 보낸 경우에만 변경합니다.
    if (folder !== undefined) {
      if (
        typeof folder !== "string" ||
        !(await isValidFolder(folder))
      ) {
        return res.status(400).json({
          message: "존재하지 않는 폴더입니다.",
        });
      }

      update.folder = folder;
    }
// 새 파일을 선택한 경우
const parsed = parseAttachment(req.body.attachment);

if (parsed.error) {
  return res.status(400).json({
    message: parsed.error,
  });
}

if (parsed.file) {
  update.fileName = parsed.file.fileName;
  update.fileSize = parsed.file.fileSize;
  update.fileData = parsed.file.fileData;
} else if (req.body.removeAttachment === true) {
  // 기존 첨부파일을 제거한 경우
  update.fileName = "";
  update.fileSize = 0;
  update.fileData = null;
}
    const diary = await Diary.findByIdAndUpdate(id, update, {
      returnDocument: "after",
      runValidators: true,
    });

    if (!diary) {
      return res.status(404).json({
        message: "일기를 찾을 수 없습니다.",
      });
    }

    res.json(diary);
  } catch (error) {
    console.error("일기 수정 실패:", error.name);
    res.status(500).json({ message: "일기를 수정하지 못했습니다." });
  }
});
// 일기의 첨부파일 다운로드
app.get("/api/diaries/:id/file", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "잘못된 일기 ID입니다.",
      });
    }

    await connectDB();

    // 목록 조회에서는 제외했던 파일 내용을 여기서만 가져옵니다.
    const diary = await Diary.findById(id).select("+fileData");

    if (!diary || !diary.fileName || !diary.fileData) {
      return res.status(404).json({
        message: "첨부파일을 찾을 수 없습니다.",
      });
    }

    // 파일을 브라우저에서 실행하지 않고 다운로드하도록 설정합니다.
    res.attachment(diary.fileName);
    res.type("application/octet-stream");
    res.set("X-Content-Type-Options", "nosniff");

    res.send(diary.fileData);
  } catch (error) {
    console.error("파일 다운로드 실패:", error.name);

    res.status(500).json({
      message: "파일을 다운로드하지 못했습니다.",
    });
  }
});
// 일기 삭제
app.delete("/api/diaries/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "잘못된 일기 ID입니다.",
      });
    }

    await connectDB();

    const diary = await Diary.findByIdAndDelete(id);

    if (!diary) {
      return res.status(404).json({
        message: "일기를 찾을 수 없습니다.",
      });
    }

    res.json({ message: "일기가 삭제되었습니다." });
  } catch (error) {
    console.error("일기 삭제 실패:", error.name);
    res.status(500).json({ message: "일기를 삭제하지 못했습니다." });
  }
});
// 일기에 첨부된 사진 보여주기
app.get("/api/diaries/:id/image", async (req, res) => {
  try {
    const { id } = req.params;

    // 올바른 일기 ID인지 확인
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: "잘못된 일기 ID입니다."
      });
    }

    await connectDB();

    // 기본 조회에서 제외된 파일 데이터도 함께 가져오기
    const diary = await Diary.findById(id).select("+fileData");

    if (!diary || !diary.fileData) {
      return res.status(404).json({
        message: "첨부파일을 찾을 수 없습니다."
      });
    }

    const file = diary.fileData;
    let imageType = "";

    // 파일 내용을 확인해 이미지 종류 판단
    const pngSignature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a
    ]);

    if (
      file.length >= 8 &&
      file.subarray(0, 8).equals(pngSignature)
    ) {
      imageType = "image/png";
    } else if (
      file.length >= 3 &&
      file[0] === 0xff &&
      file[1] === 0xd8 &&
      file[2] === 0xff
    ) {
      imageType = "image/jpeg";
    } else if (
      file.length >= 6 &&
      ["GIF87a", "GIF89a"].includes(
        file.subarray(0, 6).toString("ascii")
      )
    ) {
      imageType = "image/gif";
    } else if (
      file.length >= 12 &&
      file.subarray(0, 4).toString("ascii") === "RIFF" &&
      file.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
      imageType = "image/webp";
    }

    if (!imageType) {
      return res.status(415).json({
        message: "미리보기를 지원하지 않는 파일입니다."
      });
    }

    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store");
    res.type(imageType);

    return res.send(file);
  } catch (error) {
    console.error("이미지 조회 실패:", error.name);

    return res.status(500).json({
      message: "이미지를 불러오지 못했습니다."
    });
  }
});
// 내 컴퓨터에서 실행할 때 서버 시작
if (require.main === module) {
  app.listen(3000, () => {
    console.log("서버 실행 중: http://localhost:3000");
  });
}

module.exports = app;