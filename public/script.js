const form = document.getElementById("diary-form");
const titleInput = document.getElementById("title");
const contentInput = document.getElementById("content");
const folderSelect = document.getElementById("folder-select");

const fileInput = document.getElementById("file-input");
const currentFileArea = document.getElementById("current-file-area");
const currentFileName = document.getElementById("current-file-name");
const removeFile = document.getElementById("remove-file");

const diaryList = document.getElementById("diary-list");
const message = document.getElementById("message");
const formHeading = document.getElementById("form-heading");
const saveButton = document.getElementById("save-button");
const cancelButton = document.getElementById("cancel-button");

const profileName = document.getElementById("profile-name");
const profileIntro = document.getElementById("profile-intro");
const profileForm = document.getElementById("profile-form");
const profileNameInput = document.getElementById("profile-name-input");
const profileIntroInput = document.getElementById("profile-intro-input");
const profileToggle = document.getElementById("profile-toggle");
const profileCancel = document.getElementById("profile-cancel");

const allDiariesButton = document.getElementById("all-diaries-button");
const folderList = document.getElementById("folder-list");
const folderForm = document.getElementById("folder-form");
const folderNameInput = document.getElementById("folder-name");

const deleteDialog = document.getElementById("delete-dialog");
const deleteCancel = document.getElementById("delete-cancel");
const deleteConfirm = document.getElementById("delete-confirm");

let editingId = null;
let deletingId = null;

let selectedFolder = "전체";
let folders = [];
let diaries = [];

// 서버에 요청 보내기
async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "요청에 실패했습니다.");
  }

  return data;
}

// 작성창 초기화
function resetForm() {
  editingId = null;
  form.reset();

  formHeading.textContent = "오늘의 일기 쓰기";
  saveButton.textContent = "일기 저장하기";
  cancelButton.hidden = true;

  currentFileArea.hidden = true;
  currentFileName.textContent = "";
  removeFile.checked = false;
}

// 프로필 화면에 표시
function renderProfile(settings) {
  profileName.textContent = settings.profileName || "나의 페이지";
  profileIntro.textContent = settings.profileIntro || "";

  profileNameInput.value = settings.profileName || "";
  profileIntroInput.value = settings.profileIntro || "";
}

// 폴더 목록과 선택창 표시
function renderFolders() {
  const currentValue = folderSelect.value || "미분류";
  const allFolders = ["미분류", ...folders];

  folderList.replaceChildren();
  folderSelect.replaceChildren();

  allFolders.forEach((folder) => {
    // 폴더 한 줄
    const row = document.createElement("div");
    row.className = "folder-row";

    // 왼쪽 폴더 버튼
    const button = document.createElement("button");

    button.type = "button";
    button.className = "folder-button";
    button.textContent = `📁 ${folder}`;

    if (selectedFolder === folder) {
      button.classList.add("active");
    }

    button.addEventListener("click", () => {
      selectedFolder = folder;
      renderFolders();
      renderDiaries();
    });

    row.appendChild(button);

    // 미분류를 제외한 폴더에만 수정·삭제 버튼 표시
    if (folder !== "미분류") {
      const controls = document.createElement("div");
      controls.className = "folder-controls";

      const renameButton = document.createElement("button");
      renameButton.type = "button";
      renameButton.className = "folder-control-button";
      renameButton.textContent = "수정";
      renameButton.setAttribute(
        "aria-label",
        `${folder} 폴더 이름 수정`
      );

      renameButton.addEventListener("click", () => {
        openFolderManager("rename", folder);
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "folder-control-button folder-delete";
      deleteButton.textContent = "삭제";
      deleteButton.setAttribute(
        "aria-label",
        `${folder} 폴더 삭제`
      );

      deleteButton.addEventListener("click", () => {
        openFolderManager("delete", folder);
      });

      controls.append(renameButton, deleteButton);
      row.appendChild(controls);
    }

    folderList.appendChild(row);

    // 일기 작성창의 폴더 선택 항목
    const option = document.createElement("option");
    option.value = folder;
    option.textContent = folder;

    folderSelect.appendChild(option);
  });

  folderSelect.value = allFolders.includes(currentValue)
    ? currentValue
    : "미분류";

  allDiariesButton.classList.toggle(
    "active",
    selectedFolder === "전체"
  );
}

// 폴더 관리창 요소
const folderManageDialog = document.getElementById(
  "folder-manage-dialog"
);

const folderManageForm = document.getElementById(
  "folder-manage-form"
);

const folderDialogTitle = document.getElementById(
  "folder-dialog-title"
);

const folderDialogMessage = document.getElementById(
  "folder-dialog-message"
);

const folderNewNameLabel = document.getElementById(
  "folder-new-name-label"
);

const folderNewName = document.getElementById(
  "folder-new-name"
);

const folderManageCancel = document.getElementById(
  "folder-manage-cancel"
);

const folderManageConfirm = document.getElementById(
  "folder-manage-confirm"
);

let folderAction = null;
let folderBeingManaged = null;
let folderManageBusy = false;

// 폴더 수정 또는 삭제 창 열기
function openFolderManager(action, folder) {
  folderAction = action;
  folderBeingManaged = folder;

  const isRename = action === "rename";

  folderDialogTitle.textContent = isRename
    ? "폴더 이름 수정"
    : "폴더 삭제";

  folderDialogMessage.textContent = isRename
    ? `"${folder}" 폴더의 새 이름을 입력해주세요.`
    : `"${folder}" 폴더를 삭제하시겠습니까? 일기는 미분류로 이동합니다.`;

  folderNewNameLabel.hidden = !isRename;
  folderNewName.required = isRename;
  folderNewName.value = isRename ? folder : "";

  folderManageConfirm.textContent = isRename ? "저장" : "삭제";

  folderManageDialog.showModal();

  if (isRename) {
    folderNewName.focus();
    folderNewName.select();
  } else {
    folderManageCancel.focus();
  }
}

// 취소 버튼
folderManageCancel.addEventListener("click", () => {
  if (!folderManageBusy) {
    folderManageDialog.close();
  }
});

// 작업 중에는 ESC로 창이 닫히지 않도록 설정
folderManageDialog.addEventListener("cancel", (event) => {
  if (folderManageBusy) {
    event.preventDefault();
  }
});

// 폴더 수정 또는 삭제 요청
folderManageForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (folderManageBusy || !folderBeingManaged) {
    return;
  }

  const action = folderAction;
  const oldName = folderBeingManaged;
  const newName = folderNewName.value.trim();
  const previousFolderSelection = folderSelect.value;

  if (action === "rename" && !newName) {
    folderDialogMessage.textContent = "새 폴더 이름을 입력해주세요.";
    folderNewName.focus();
    return;
  }

  folderManageBusy = true;
  folderManageConfirm.disabled = true;
  folderManageCancel.disabled = true;

  try {
    const result = await request("/api/folders/manage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action,
        oldName,
        newName,
      }),
    });

    folders = result.folders || [];

    // 현재 보고 있는 폴더도 함께 변경
    if (selectedFolder === oldName) {
      selectedFolder = action === "rename"
        ? newName
        : "미분류";
    }

    renderFolders();

    // 일기 작성창에서 선택한 폴더도 함께 변경
    if (previousFolderSelection === oldName) {
      folderSelect.value = action === "rename"
        ? newName
        : "미분류";
    }

    folderManageDialog.close();

    message.textContent = action === "rename"
      ? "폴더 이름이 수정되었습니다."
      : "폴더가 삭제되고 일기는 미분류로 이동했습니다.";

    await loadDiaries();
  } catch (error) {
    // 창 안에서 오류를 확인할 수 있도록 표시
    folderDialogMessage.textContent = error.message;
  } finally {
    folderManageBusy = false;
    folderManageConfirm.disabled = false;
    folderManageCancel.disabled = false;
  }
});
// 설정 불러오기
async function loadSettings() {
  try {
    const settings = await request("/api/settings");

    folders = settings.folders || [];

    renderProfile(settings);
    renderFolders();
  } catch (error) {
    message.textContent = error.message;
    renderFolders();
  }
}

// 일기 목록을 화면에 표시
function renderDiaries() {
  diaryList.replaceChildren();

  const visibleDiaries = diaries.filter((diary) => {
    const diaryFolder = diary.folder || "미분류";

    return selectedFolder === "전체" || diaryFolder === selectedFolder;
  });

  if (visibleDiaries.length === 0) {
    const empty = document.createElement("div");

    empty.className = "empty-message";
    empty.textContent = "이곳에 아직 작성한 일기가 없어요.";

    diaryList.appendChild(empty);
    return;
  }

  visibleDiaries.forEach((diary) => {
    const item = document.createElement("article");
    item.className = "diary-item";

    const title = document.createElement("h4");
    title.textContent = diary.title;

    const date = document.createElement("p");
    date.className = "diary-date";
    date.textContent = new Date(diary.createdAt).toLocaleString("ko-KR");

    const folder = document.createElement("span");
    folder.className = "diary-folder";
    folder.textContent = `📁 ${diary.folder || "미분류"}`;

    const content = document.createElement("p");
    content.className = "diary-content";
    content.textContent = diary.content;

    const actions = document.createElement("div");
    actions.className = "diary-actions";

    // 수정 버튼
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "diary-action";
    editButton.textContent = "수정";

    editButton.addEventListener("click", () => {
      editingId = diary._id;

      titleInput.value = diary.title;
      contentInput.value = diary.content;
      folderSelect.value = diary.folder || "미분류";

      fileInput.value = "";
removeFile.checked = false;

if (diary.fileName) {
  currentFileArea.hidden = false;
  currentFileName.textContent = `현재 파일: ${diary.fileName}`;
} else {
  currentFileArea.hidden = true;
  currentFileName.textContent = "";
}
      formHeading.textContent = "일기 수정하기";
      saveButton.textContent = "수정 저장하기";
      cancelButton.hidden = false;
      message.textContent = "";

      titleInput.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // 삭제 버튼
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "diary-action delete";
    deleteButton.textContent = "삭제";

    deleteButton.addEventListener("click", () => {
      deletingId = diary._id;
      deleteDialog.showModal();
      deleteCancel.focus();
    });
actions.append(editButton, deleteButton);

item.append(title, date, folder, content);

// 첨부파일이 있으면 사진과 다운로드 링크 표시
if (diary.fileName) {
  // 파일 이름이 지원하는 사진 형식인 경우
  const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(
    diary.fileName
  );

  if (isImage) {
    const image = document.createElement("img");

    image.className = "diary-image";
    image.alt = `첨부 사진: ${diary.fileName}`;
    image.loading = "lazy";

    // 사진을 불러오지 못하면 깨진 이미지 표시 제거
    image.addEventListener("error", () => {
      image.remove();
    });

    image.src = `/api/diaries/${diary._id}/image`;

    item.appendChild(image);
  }

  // 기존 다운로드 기능 유지
  const fileLink = document.createElement("a");

  fileLink.className = "file-link";
  fileLink.href = `/api/diaries/${diary._id}/file`;
  fileLink.textContent = `📎 ${diary.fileName} 다운로드`;

  item.appendChild(fileLink);
}

item.appendChild(actions);
    diaryList.appendChild(item);
  });
}

// 일기 목록 불러오기
async function loadDiaries() {
  try {
    diaries = await request("/api/diaries");
    renderDiaries();
  } catch (error) {
    diaryList.textContent = "일기 목록을 불러오지 못했습니다.";
    message.textContent = error.message;
  }
}

// 전체 일기 보기
allDiariesButton.addEventListener("click", () => {
  selectedFolder = "전체";
  renderFolders();
  renderDiaries();
});

// 프로필 수정창 열기
profileToggle.addEventListener("click", () => {
  profileForm.hidden = !profileForm.hidden;

  if (!profileForm.hidden) {
    profileNameInput.focus();
  }
});

// 프로필 수정 취소
profileCancel.addEventListener("click", () => {
  profileForm.hidden = true;
  profileNameInput.value = profileName.textContent;
  profileIntroInput.value = profileIntro.textContent;
});

// 프로필 저장
profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const settings = await request("/api/profile", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        profileName: profileNameInput.value,
        profileIntro: profileIntroInput.value,
      }),
    });

    renderProfile(settings);
    profileForm.hidden = true;
    message.textContent = "프로필이 저장되었습니다.";
  } catch (error) {
    message.textContent = error.message;
  }
});

// 새 폴더 만들기
folderForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = folderNameInput.value.trim();

  if (!name) {
    message.textContent = "폴더 이름을 입력해주세요.";
    return;
  }

  try {
    const settings = await request("/api/folders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
    });

    folders = settings.folders || [];
    folderNameInput.value = "";

    renderFolders();

    message.textContent = "폴더가 준비되었습니다.";
  } catch (error) {
    message.textContent = error.message;
  }
});
// 파일을 서버로 보낼 수 있는 형태로 읽기
function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result);
      const commaIndex = result.indexOf(",");

      if (commaIndex === -1) {
        reject(new Error("파일을 읽지 못했습니다."));
        return;
      }

      resolve({
        name: file.name,
        data: result.slice(commaIndex + 1),
      });
    };

    reader.onerror = () => {
      reject(new Error("파일을 읽지 못했습니다."));
    };

    reader.readAsDataURL(file);
  });
}
// 일기 작성 또는 수정
// 일기 작성 또는 수정
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  const folder = folderSelect.value;
  const selectedFile = fileInput.files[0];

  if (!title || !content) {
    message.textContent = "제목과 내용을 모두 입력해주세요.";
    return;
  }

  if (selectedFile && selectedFile.size > 1024 * 1024) {
    message.textContent = "파일은 1MB 이하로 선택해주세요.";
    return;
  }

  if (selectedFile && selectedFile.size === 0) {
    message.textContent = "빈 파일은 첨부할 수 없습니다.";
    return;
  }

  const isEditing = Boolean(editingId);

  const url = isEditing
    ? `/api/diaries/${editingId}`
    : "/api/diaries";

  saveButton.disabled = true;
  message.textContent = "저장 중입니다...";

  try {
    let attachment = null;

    if (selectedFile) {
      attachment = await readFile(selectedFile);
    }

    await request(url, {
      method: isEditing ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title,
        content,
        folder,
        attachment,
        removeAttachment: removeFile.checked,
      }),
    });

    resetForm();

    message.textContent = isEditing
      ? "일기가 수정되었습니다."
      : "소중한 일기가 저장되었습니다.";

    await loadDiaries();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
});

// 일기 수정 취소
cancelButton.addEventListener("click", () => {
  resetForm();
  message.textContent = "수정을 취소했습니다.";
});

// 삭제 취소
deleteCancel.addEventListener("click", () => {
  deletingId = null;
  deleteDialog.close();
});

deleteDialog.addEventListener("close", () => {
  deletingId = null;
});

// 삭제 확인
deleteConfirm.addEventListener("click", async () => {
  if (!deletingId) {
    return;
  }

  const id = deletingId;

  deleteConfirm.disabled = true;
  deleteCancel.disabled = true;

  try {
    await request(`/api/diaries/${id}`, {
      method: "DELETE",
    });

    if (editingId === id) {
      resetForm();
    }

    deleteDialog.close();
    message.textContent = "일기가 삭제되었습니다.";

    await loadDiaries();
  } catch (error) {
    deleteDialog.close();
    message.textContent = error.message;
  } finally {
    deleteConfirm.disabled = false;
    deleteCancel.disabled = false;
  }
});

// 처음 화면을 열 때 실행
async function start() {
  await loadSettings();
  await loadDiaries();
}

start();