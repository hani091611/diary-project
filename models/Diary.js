const mongoose = require("mongoose");

const diarySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    content: {
      type: String,
      required: true,
      trim: true,
    },

    folder: {
      type: String,
      default: "미분류",
      trim: true,
    },

    // 첨부파일 이름
    fileName: {
      type: String,
      default: "",
    },

    // 첨부파일 크기
    fileSize: {
      type: Number,
      default: 0,
    },

    // 첨부파일 내용
    // 일반적인 일기 목록 조회에는 포함하지 않습니다.
    fileData: {
      type: Buffer,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Diary", diarySchema);