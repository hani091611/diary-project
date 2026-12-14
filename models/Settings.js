const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema({
  _id: {
    type: String,
    default: "main",
  },

  profileName: {
    type: String,
    default: "나의 페이지",
  },

  profileIntro: {
    type: String,
    default: "오늘도 반가워요!",
  },

  folders: {
    type: [String],
    default: [],
  },
});

module.exports = mongoose.model("Settings", settingsSchema);