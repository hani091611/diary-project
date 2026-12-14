require("dotenv").config();

const mongoose = require("mongoose");

async function testConnection() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI가 설정되지 않았습니다.");
    }

    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: "diaryDB",
    });

    console.log("MongoDB 연결 성공!");
  } catch (error) {
    console.error("MongoDB 연결 실패:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

testConnection();