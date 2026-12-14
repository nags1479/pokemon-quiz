(function() {
  function isGuestNow() {
    return (localStorage.getItem("currentPokemonUser") || window.currentUser || "Guest") === "Guest";
  }

  function setupGuestUI() {
    const menu = document.getElementById("menuScreen");
    if (menu && !document.getElementById("guestHeroBanner")) {
      const hero = document.createElement("div");
      hero.id = "guestHeroBanner";
      hero.style.cssText = "background:linear-gradient(135deg,rgba(123,92,255,.22),rgba(46,204,113,.14));border:1px solid rgba(167,139,250,.45);border-radius:18px;padding:20px;margin-bottom:18px;text-align:center;";
      hero.innerHTML =
        '<div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:#c4b5fd;font-weight:700;">⚡ Free Browser Pokémon Game</div>' +
        '<h2 style="margin:6px 0 8px;font-size:24px;">Guess. Catch Shinies. Trade & Chat Live.</h2>' +
        '<p style="max-width:560px;margin:0 auto 14px;opacity:.9;font-size:14px;">Try <b>5 free quiz questions</b> right now as a Guest, or create a free Trainer account in 10 seconds to save your Pokédex, earn coins, join group chats, and trade with friends!</p>' +
        '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
        '<button onclick="v2Go(\'quiz\')" style="background:#7b5cff;color:#fff;font-weight:700;padding:10px 18px;border-radius:12px;">▶ Play Guest Demo (5 Questions)</button>' +
        '<button onclick="v2Go(\'accounts\')" style="background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);padding:10px 18px;border-radius:12px;">✨ Create Free Trainer Account</button>' +
        '</div>';
      menu.prepend(hero);
    }

    if (!document.getElementById("guestGateModal")) {
      const modal = document.createElement("div");
      modal.id = "guestGateModal";
      modal.style.cssText = "display:none;position:fixed;inset:0;background:rgba(5,5,15,.82);z-index:9999;align-items:center;justify-content:center;padding:16px;";
      modal.innerHTML =
        '<div style="background:#18162a;border:1px solid #7b5cff;border-radius:20px;max-width:440px;width:100%;padding:24px;text-align:center;color:#fff;box-shadow:0 20px 50px rgba(0,0,0,.6);">' +
        '<div style="font-size:34px;margin-bottom:6px;">🔒</div>' +
        '<h3 id="guestGateTitle" style="margin:0 0 8px;">Unlock Full Trainer Access</h3>' +
        '<p id="guestGateText" style="font-size:14px;opacity:.9;line-height:1.5;margin-bottom:16px;">Create a free Trainer account to play unlimited quiz levels, save your Pokédex & coins, add friends, and trade Pokémon!</p>' +
        '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
        '<button onclick="closeGuestGate(); v2Go(\'accounts\');" style="background:#7b5cff;color:#fff;font-weight:700;padding:10px 16px;border-radius:12px;">✨ Sign Up / Sign In</button>' +
        '<button onclick="closeGuestGate(); v2Go(\'home\');" style="background:rgba(255,255,255,.1);padding:10px 16px;border-radius:12px;">Maybe Later</button>' +
        '</div></div>';
      document.body.appendChild(modal);
    }
  }

  window.openGuestGate = function(title, text) {
    setupGuestUI();
    const modal = document.getElementById("guestGateModal");
    if (!modal) return;
    if (title) document.getElementById("guestGateTitle").innerText = title;
    if (text) document.getElementById("guestGateText").innerText = text;
    modal.style.display = "flex";
  };

  window.closeGuestGate = function() {
    const modal = document.getElementById("guestGateModal");
    if (modal) modal.style.display = "none";
  };

  const locked = new Set(["friends", "chat", "groups", "trading", "shop", "rewards", "achievements"]);
  const prevGo = window.v2Go;
  window.v2Go = async function(section) {
    setupGuestUI();
    const hero = document.getElementById("guestHeroBanner");
    if (hero) hero.style.display = isGuestNow() ? "block" : "none";
    if (isGuestNow() && locked.has(section)) {
      openGuestGate("🔒 Trainer Account Required", "Guests can play the 5-question Quiz Demo and view Home. Create a free account in 10 seconds to unlock Friends, Live Chat, Groups, Trading, Shop, and Daily Rewards!");
      return;
    }
    if (prevGo) await prevGo(section);
  };

  const prevLoad = window.loadPokemon;
  window.loadPokemon = async function() {
    answered = false;
    nextBtn.disabled = true;
    document.getElementById("pokeball").style.display = "none";
    document.getElementById("answers").innerHTML = "";
    document.getElementById("hint").innerText = "";
    document.getElementById("pokemonImage").style.display = "none";
    document.getElementById("silhouette").style.display = "block";
    clearSilhouetteImage();
    try {
      const res = await fetch("/api/game/question", { credentials: "include" });
      const data = await res.json();
      if (data.limitReached) {
        document.getElementById("hint").innerText = "Guest Demo complete (5/5)! Create a free account to continue.";
        openGuestGate("🎉 You Completed the 5-Question Guest Demo!", "Sign up for a free Trainer account in 10 seconds to play unlimited quiz levels, save your Pokédex & Shiny catches forever, and chat or trade with friends!");
        return;
      }
      if (!res.ok || !data.success) throw new Error(data.message || "Failed");
      if (data.guestQuestion) {
        document.getElementById("hint").innerHTML = '<span style="color:#c4b5fd;font-weight:bold;">🎮 Guest Demo: Question ' + data.guestQuestion + ' of 5</span> — Sign up to save catches & unlock unlimited levels!';
      }
      currentSprite = await preloadImage(data.sprite).catch(() => data.sprite);
      setSilhouetteImage(currentSprite);
      const imageEl = document.getElementById("pokemonImage");
      imageEl.src = currentSprite;
      imageEl.style.display = "none";
      document.getElementById("answers").innerHTML = data.options.map(function(name) {
        return '<button onclick="checkAnswer(\'' + name.replace(/'/g, "\\'") + '\')">' + escapeHTML(name) + '</button>';
      }).join("");
      document.getElementById("bar").style.width = Math.min(score * 5, 100) + "%";
    } catch (err) {
      if (prevLoad) return prevLoad.apply(this, arguments);
    }
  };
  try { loadPokemon = window.loadPokemon; } catch (e) {}

  setTimeout(function() {
    setupGuestUI();
    const hero = document.getElementById("guestHeroBanner");
    if (hero) hero.style.display = isGuestNow() ? "block" : "none";
  }, 400);
})();
