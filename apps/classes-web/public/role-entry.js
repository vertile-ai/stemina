const roles = {
  student: {
    detail: "Classes, practice and feedback",
    path: '<path d="m2 10 10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 10v7"/>',
  },
  teacher: {
    detail: "Lessons, students and marking",
    path: '<rect x="3" y="3" width="18" height="13" rx="2"/><path d="m7 11 3-3 3 2 4-4M12 16v4m-4 2 4-2 4 2"/>',
  },
  parent: {
    detail: "Family timetable and progress",
    path: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m1-6a5 5 0 0 1 5 5v1"/>',
  },
};
function icon(key) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    roles[key].path +
    "</svg>"
  );
}

const params = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", location.pathname);
const invitationKey = params.get("invite");
const invitedRole = params.get("role");
const notice = document.querySelector("#notice");
notice.textContent = params.get("notice") || "";
document.querySelector(".art").innerHTML = ["teacher", "parent", "student"]
  .map((role) => `<span class="tile">${icon(role)}</span>`)
  .join("");
const list = document.querySelector("#roles");
for (const [role, item] of Object.entries(roles)) {
  const restarting = params.get("restart") === "1" && Object.hasOwn(roles, invitedRole);
  if ((invitationKey || restarting) && invitedRole !== role) continue;
  const button = document.createElement("button");
  button.className = "row";
  button.dataset.track = `signin.role:${role}`;
  button.title = item.detail;
  button.innerHTML = `<span class="icon ${role}">${icon(role)}</span><b>I’m a ${role}</b><span class="arrow" aria-hidden="true">→</span>`;
  list.append(button);
  button.onclick = async () => {
    for (const choice of list.children) choice.disabled = true;
    try {
      const response = await fetch("/api/vertile/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role, invitationKey }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      location.assign(result.url);
    } catch (error) {
      notice.textContent =
        error.message || "Could not reach the sign-in service. Try again.";
      for (const choice of list.children) choice.disabled = false;
    }
  };
  if (restarting) button.click();
}
