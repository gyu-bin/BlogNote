const DEFAULT_BLOG_ID = "rbqls6651";
const input = document.getElementById("blogId");
const status = document.getElementById("status");

chrome.storage.sync.get(["blogId"], (data) => {
  input.value = data.blogId || DEFAULT_BLOG_ID;
});

document.getElementById("save").addEventListener("click", () => {
  const blogId = input.value.trim() || DEFAULT_BLOG_ID;
  chrome.storage.sync.set({ blogId }, () => {
    status.textContent = `저장됨 (${blogId})`;
  });
});
