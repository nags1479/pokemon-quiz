(function() {
  function setupRecoveryUI() {
    const newPassEl = document.getElementById("newPassword");
    if (newPassEl && !document.getElementById("newSecurityQuestion")) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "margin-top:10px;text-align:left;";
      wrap.innerHTML =
        '<label style="font-size:12px;font-weight:700;color:#c4b5fd;display:block;margin-bottom:4px;">🔑 Choose Your Own Recovery Question (Pick one you will ALWAYS remember!)</label>' +
        '<input id="newSecurityQuestion" type="text" maxlength="120" placeholder="Example: What was my first Pokémon or pet\'s name?" style="width:100%;margin-bottom:6px;">' +
        '<input id="newSecurityAnswer" type="text" maxlength="60" placeholder="Your Secret Answer (something you will never forget)" style="width:100%;">' +
        '<div class="smallText" style="margin-top:3px;opacity:.85;">💡 Tip: Use a memorable fact only you know — this lets you reset your password if you forget it after exams or clearing cache.</div>';
      newPassEl.insertAdjacentElement("afterend", wrap);
    }

    const loginPassEl = document.getElementById("loginPassword");
    if (loginPassEl && !document.getElementById("forgotPassBox")) {
      const boxWrap = document.createElement("div");
      boxWrap.innerHTML =
        '<div style="margin-top:10px;"><button type="button" onclick="toggleForgotPasswordBox()" style="background:transparent;border:1px solid rgba(167,139,250,.4);font-size:12px;padding:6px 12px;">❓ Forgot Password?</button></div>' +
        '<div id="forgotPassBox" style="display:none;margin-top:12px;padding:14px;border-radius:14px;background:rgba(123,92,255,.12);border:1px solid rgba(167,139,250,.35);text-align:left;">' +
        '<h4 style="margin:0 0 8px;">Reset Forgotten Password</h4>' +
        '<input id="resetUsernameInput" type="text" placeholder="Enter your username" style="width:100%;margin-bottom:8px;">' +
        '<button type="button" onclick="loadRecoveryQuestion()">1. Load My Security Question</button>' +
        '<div id="recoveryQuestionArea" style="display:none;margin-top:10px;">' +
        '<div style="font-size:13px;margin-bottom:6px;"><b>Your Question:</b> <span id="recoveryQuestionText" style="color:#d8b4ff;"></span></div>' +
        '<input id="resetAnswerInput" type="text" placeholder="Enter your secret answer" style="width:100%;margin-bottom:6px;">' +
        '<input id="resetNewPasswordInput" type="password" placeholder="New password (min 10 characters)" style="width:100%;margin-bottom:8px;">' +
        '<button type="button" class="goodBtn" onclick="submitPasswordReset()">2. Reset Password</button>' +
        '</div><div id="resetPassMsg" class="smallText" style="margin-top:8px;font-weight:bold;"></div></div>';
      loginPassEl.parentElement.appendChild(boxWrap);
    }
  }

  window.toggleForgotPasswordBox = function() {
    const box = document.getElementById("forgotPassBox");
    if (box) box.style.display = box.style.display === "none" ? "block" : "none";
  };

  window.loadRecoveryQuestion = async function() {
    const username = document.getElementById("resetUsernameInput").value.trim();
    const msgEl = document.getElementById("resetPassMsg");
    if (!username) { msgEl.innerText = "Enter your username first."; return; }
    msgEl.innerText = "Checking account...";
    try {
      const res = await fetch("/api/auth/recovery-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        msgEl.innerText = data.message || "Could not load security question.";
        document.getElementById("recoveryQuestionArea").style.display = "none";
        return;
      }
      document.getElementById("recoveryQuestionText").innerText = data.question;
      document.getElementById("recoveryQuestionArea").style.display = "block";
      msgEl.innerText = "Answer your question below and set a new password.";
    } catch (e) {
      msgEl.innerText = "Server error loading security question.";
    }
  };

  window.submitPasswordReset = async function() {
    const username = document.getElementById("resetUsernameInput").value.trim();
    const securityAnswer = document.getElementById("resetAnswerInput").value.trim();
    const newPassword = document.getElementById("resetNewPasswordInput").value;
    const msgEl = document.getElementById("resetPassMsg");
    msgEl.innerText = "Resetting password...";
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, securityAnswer, newPassword })
      });
      const data = await res.json();
      msgEl.innerText = data.message || "Done.";
      if (res.ok && data.success) {
        document.getElementById("resetAnswerInput").value = "";
        document.getElementById("resetNewPasswordInput").value = "";
      }
    } catch (e) {
      msgEl.innerText = "Server error resetting password.";
    }
  };

  const origCreate = window.createAccount;
  window.createAccount = async function() {
    const sqEl = document.getElementById("newSecurityQuestion");
    const saEl = document.getElementById("newSecurityAnswer");
    const sq = (sqEl ? sqEl.value : "").trim();
    const sa = (saEl ? saEl.value : "").trim();
    if (sq.length < 5) { showAccountMsg("Enter a recovery question (at least 5 characters) that you will always remember."); return; }
    if (sa.length < 3) { showAccountMsg("Enter a secret answer (at least 3 characters)."); return; }

    const origFetch = window.fetch;
    window.fetch = function(url, opts) {
      if (url === "/api/auth/register" && opts && opts.body) {
        const parsed = JSON.parse(opts.body);
        parsed.securityQuestion = sq;
        parsed.securityAnswer = sa;
        opts.body = JSON.stringify(parsed);
      }
      return origFetch.apply(this, arguments);
    };
    try {
      await origCreate.apply(this, arguments);
      const msg = document.getElementById("accountMsg");
      if (msg && msg.innerText.includes("created")) {
        if (sqEl) sqEl.value = "";
        if (saEl) saEl.value = "";
      }
    } finally {
      window.fetch = origFetch;
    }
  };
  try { createAccount = window.createAccount; } catch (e) {}

  setTimeout(setupRecoveryUI, 400);
})();