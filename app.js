(() => {
  "use strict";

  const DB_NAME = "little-place-called-us";
  const DB_VERSION = 1;
  const STORE = "media";
  const memoryForm = document.querySelector("#memory-form");
  const fileInput = document.querySelector("#memory-files");
  const captionInput = document.querySelector("#memory-caption");
  const musicInput = document.querySelector("#music-file");
  const timeline = document.querySelector("#timeline");
  const filmMedia = document.querySelector("#film-media");
  const filmEmpty = document.querySelector("#film-empty");
  const filmCaption = document.querySelector("#film-caption");
  const filmCounter = document.querySelector("#film-counter");
  const filmProgress = document.querySelector("#film-progress");
  const filmPlay = document.querySelector("#film-play");
  const toast = document.querySelector("#toast");
  let db;
  let media = [];
  let musicItem = null;
  let moviePlaying = false;
  let urls = [];
  let movieIndex = 0;
  let movieTimer;
  let lightboxIndex = 0;
  let toastTimer;

  const openDB = () => new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("This browser does not support local media storage."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open browser storage."));
  });

  const requestResult = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Browser storage request failed."));
  });

  const getAllMedia = async () => {
    const transaction = db.transaction(STORE, "readonly");
    return requestResult(transaction.objectStore(STORE).getAll());
  };

  const saveMedia = async (item) => {
    const transaction = db.transaction(STORE, "readwrite");
    await requestResult(transaction.objectStore(STORE).put(item));
  };

  const deleteMedia = async (id) => {
    const transaction = db.transaction(STORE, "readwrite");
    await requestResult(transaction.objectStore(STORE).delete(id));
  };

  const showToast = (message) => {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
  };

  const readStoredJSON = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
    } catch (error) {
      console.error(`Could not read ${key} from browser storage.`, error);
      return fallback;
    }
  };

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportFilename = (item, index, directory) => {
    const extension = item.name?.match(/\.[a-z0-9]{1,8}$/i)?.[0]?.toLowerCase()
      || (item.type.startsWith("video/") ? ".mp4" : item.type.startsWith("audio/") ? ".mp3" : ".jpg");
    const suffix = String(item.id).replace(/[^a-z0-9]/gi, "").slice(-8) || "memory";
    const base = item.type.startsWith("audio/") ? "background-music" : `memory-${String(index + 1).padStart(2, "0")}`;
    return `${directory}/${base}-${suffix}${extension}`;
  };

  const orderMedia = (items) => {
    const order = readStoredJSON("little-place-media-order", []);
    return [...items].sort((a, b) => {
      const aIndex = order.indexOf(a.id);
      const bIndex = order.indexOf(b.id);
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      return a.addedAt - b.addedAt;
    });
  };

  const persistMediaEdits = async (item) => {
    await saveMedia(item);
    await refreshMedia();
    showToast("Media changes saved in this browser.");
  };

  const addMediaAction = (actions, label, onClick, ariaLabel = label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-label", ariaLabel);
    button.addEventListener("click", onClick);
    actions.append(button);
  };

  const makeMediaUrl = (item) => {
    if (item.src) return item.src;
    const url = URL.createObjectURL(item.blob);
    urls.push(url);
    return url;
  };

  const mediaElement = (item, className = "") => {
    const src = makeMediaUrl(item);
    if (item.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.src = src;
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.className = className;
      video.setAttribute("aria-label", item.caption || "Personal video");
      video.addEventListener("click", (event) => event.stopPropagation());
      return video;
    }
    const image = document.createElement("img");
    image.src = src;
    image.alt = item.caption || "Personal memory";
    image.loading = "lazy";
    image.className = className;
    image.style.transform = `rotate(${Number(item.rotation || 0)}deg)`;
    return image;
  };

  const appendParagraphs = (target, paragraphs, className = "") => {
    target.replaceChildren();
    paragraphs.forEach((text) => {
      const paragraph = document.createElement("p");
      if (className) paragraph.className = className;
      paragraph.textContent = text;
      target.append(paragraph);
    });
  };

  const renderStoryCopy = () => {
    const story = window.STORY_CONTENT || {};
    const opening = story.opening || {};
    document.title = story.pageTitle || document.title;
    document.querySelector(".opening-kicker").textContent = story.openingKicker || "";
    document.querySelector("#opening-subtitle").textContent = opening.subtitle || "";
    document.querySelector("#opening-copy").replaceChildren();
    (opening.intro || "").split("\n").forEach((line) => {
      const lineElement = document.createElement("span");
      lineElement.textContent = line;
      document.querySelector("#opening-copy").append(lineElement, document.createElement("br"));
    });
    document.querySelector("#intro-hello").textContent = opening.hello || "";
    appendParagraphs(document.querySelector("#intro-copy"), opening.introParagraphs || []);

    const apologyTarget = document.querySelector("#apology-notes");
    apologyTarget.replaceChildren();
    (story.apology || []).forEach((text, index) => {
      const article = document.createElement("article");
      article.className = "apology-note reveal";
      const number = document.createElement("span");
      number.className = "note-number";
      number.textContent = String(index + 1).padStart(2, "0");
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      article.append(number, paragraph);
      apologyTarget.append(article);
    });

    const appreciationTarget = document.querySelector("#appreciation-grid");
    appreciationTarget.replaceChildren();
    (story.appreciation || []).forEach(([title, message], index) => {
      const card = document.createElement("button");
      card.className = "appreciation-card reveal";
      card.type = "button";
      card.setAttribute("aria-expanded", "false");
      const top = document.createElement("span");
      top.className = "card-top";
      top.append(document.createTextNode(String(index + 1).padStart(2, "0")));
      const hint = document.createElement("i");
      hint.textContent = "tap to turn";
      top.append(hint);
      const front = document.createElement("span");
      front.className = "card-front";
      front.textContent = title;
      const back = document.createElement("span");
      back.className = "card-back";
      back.textContent = message;
      card.append(top, front, back);
      card.addEventListener("click", () => {
        card.setAttribute("aria-expanded", String(card.getAttribute("aria-expanded") !== "true"));
      });
      appreciationTarget.append(card);
    });

    const letter = story.letter || {};
    document.querySelector("#letter-greeting").textContent = letter.greeting || "";
    appendParagraphs(document.querySelector("#personal-letter"), letter.paragraphs || [], "letter-paragraph reveal");
    document.querySelector("#letter-signoff").textContent = letter.signoff || "";
    document.querySelector("#letter-signature").textContent = letter.signature || "";

    const promiseTarget = document.querySelector("#promise-list");
    promiseTarget.replaceChildren();
    (story.promises || []).forEach((text, index) => {
      const article = document.createElement("article");
      article.className = "promise reveal";
      const number = document.createElement("span");
      number.textContent = String(index + 1).padStart(2, "0");
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      const symbol = document.createElement("i");
      symbol.setAttribute("aria-hidden", "true");
      symbol.textContent = "✳";
      article.append(number, paragraph, symbol);
      promiseTarget.append(article);
    });

    const noteTarget = document.querySelector("#unsent-box");
    noteTarget.replaceChildren();
    (story.unsent || []).forEach(([title, text], index) => {
      const button = document.createElement("button");
      button.className = "little-envelope";
      button.type = "button";
      button.setAttribute("aria-expanded", "false");
      const number = document.createElement("span");
      number.className = "env-number";
      number.textContent = String(index + 1).padStart(2, "0");
      const heading = document.createElement("span");
      heading.className = "env-title";
      heading.textContent = title;
      const message = document.createElement("span");
      message.className = "env-message";
      message.textContent = text;
      const arrow = document.createElement("span");
      arrow.className = "env-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      button.append(number, heading, message, arrow);
      button.addEventListener("click", () => {
        button.setAttribute("aria-expanded", String(button.getAttribute("aria-expanded") !== "true"));
      });
      noteTarget.append(button);
    });

    const finale = story.finale || {};
    appendParagraphs(document.querySelector("#finale-letter"), finale.paragraphs || []);
    document.querySelector("#final-signoff").textContent = finale.signoff || "";
    document.querySelector("#final-signature").textContent = finale.signature || "";
    document.querySelector("#final-tagline").textContent = finale.tagline || "";
    document.querySelector("#final-thanks").textContent = finale.thanks || "";
  };

  const renderTimeline = () => {
    timeline.replaceChildren();
    if (!media.length) {
      const empty = document.createElement("div");
      empty.className = "timeline-empty";
      empty.innerHTML = '<span class="empty-stamp" aria-hidden="true">✳</span><p>Your memories will go here.</p><span>Add the photos, screenshots and small details that are actually yours.</span><button class="text-link studio-open-inline" type="button">Add a memory <span aria-hidden="true">↗</span></button>';
      timeline.append(empty);
      return;
    }
    media.forEach((item, index) => {
      const entry = document.createElement("article");
      entry.className = `timeline-entry reveal ${index % 2 ? "timeline-right" : ""}`;
      const dot = document.createElement("span");
      dot.className = "timeline-dot";
      dot.setAttribute("aria-hidden", "true");
      const card = document.createElement("button");
      card.type = "button";
      card.className = "memory-card";
      card.setAttribute("aria-label", `Open memory ${index + 1}${item.caption ? `: ${item.caption}` : ""}`);
      const visual = document.createElement("span");
      visual.className = "memory-visual";
      visual.append(mediaElement(item));
      const label = document.createElement("span");
      label.className = "memory-caption";
      label.textContent = item.caption || "A little moment";
      const kind = document.createElement("span");
      kind.className = "memory-kind";
      kind.textContent = item.type.startsWith("video/") ? "A video" : "A photo";
      card.append(visual, label, kind);
      card.addEventListener("click", () => openLightbox(index));
      entry.append(dot, card);
      timeline.append(entry);
    });
    observeReveals(timeline);
  };

  const renderAnniversaries = () => {
    const target = document.querySelector("#anniversaries");
    target.replaceChildren();
    const content = window.STORY_CONTENT || {};
    const saved = JSON.parse(localStorage.getItem("little-place-dates") || "{}");
    [
      ["Relationship anniversary", saved.relationship || content.relationshipAnniversary],
      ["Friendship anniversary", saved.friendship || content.friendshipAnniversary],
    ].forEach(([label, date]) => {
      const card = document.createElement("div");
      card.className = "anniversary-card";
      const title = document.createElement("span");
      title.textContent = label;
      const value = document.createElement("strong");
      value.textContent = date ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "A date to add, when it's right";
      card.append(title, value);
      target.append(card);
    });
  };

  const loadStudioDates = () => {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem("little-place-dates") || "{}");
    } catch (error) {
      console.error("Could not read saved anniversary dates.", error);
    }
    const content = window.STORY_CONTENT || {};
    document.querySelector("#relationship-date").value = saved.relationship || content.relationshipAnniversary || "";
    document.querySelector("#friendship-date").value = saved.friendship || content.friendshipAnniversary || "";
  };

  const renderStudioMedia = () => {
    const list = document.querySelector("#studio-media-items");
    const total = media.length + (musicItem ? 1 : 0);
    document.querySelector("#media-count").textContent = `${total} ${total === 1 ? "item" : "items"}`;
    list.replaceChildren();
    if (!total) {
      const empty = document.createElement("p");
      empty.className = "studio-empty";
      empty.textContent = "Nothing added yet.";
      list.append(empty);
      return;
    }
    media.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "studio-media-row";
      const title = document.createElement("span");
      title.className = "studio-media-name";
      title.textContent = `${item.caption || item.name}${item.isConfigured && !item.blob ? " · site file" : " · browser file"}`;
      const actions = document.createElement("span");
      actions.className = "studio-media-actions";
      addMediaAction(actions, "Caption", async () => {
        const value = window.prompt("Add a short caption (leave blank for none):", item.caption || "");
        if (value === null) return;
        item.caption = value.trim().slice(0, 240);
        await persistMediaEdits(item);
      }, `Edit caption for ${item.name}`);
      if (item.type.startsWith("image/")) {
        addMediaAction(actions, "Rotate", async () => {
          item.rotation = (Number(item.rotation || 0) + 90) % 360;
          await persistMediaEdits(item);
        }, `Rotate ${item.name}`);
      }
      if (index > 0) {
        addMediaAction(actions, "↑", () => moveMedia(item.id, -1), `Move ${item.name} earlier`);
      }
      if (index < media.length - 1) {
        addMediaAction(actions, "↓", () => moveMedia(item.id, 1), `Move ${item.name} later`);
      }
      if (item.blob) {
        addMediaAction(actions, "Download", () => {
          const localIndex = media.filter((entry) => entry.blob).findIndex((entry) => entry.id === item.id);
          downloadBlob(item.blob, exportFilename(item, localIndex, "assets/memories").split("/").pop());
        }, `Download ${item.name}`);
      }
      addMediaAction(actions, "Replace", () => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = item.type.startsWith("video/") ? "video/*" : "image/*";
        input.addEventListener("change", async () => {
          const replacement = input.files?.[0];
          if (!replacement) return;
          if ((item.type.startsWith("video/") && !replacement.type.startsWith("video/"))
            || (item.type.startsWith("image/") && !replacement.type.startsWith("image/"))) {
            showToast("Choose a file of the same media type.");
            return;
          }
          item.name = replacement.name;
          item.type = replacement.type;
          item.blob = replacement;
          item.src = undefined;
          item.rotation = 0;
          await persistMediaEdits(item);
        });
        input.click();
      }, `Replace ${item.name}`);
      addMediaAction(actions, "Remove", async () => {
        if (item.isConfigured) {
          const hidden = readStoredJSON("little-place-hidden-media", []);
          if (!hidden.includes(item.id)) hidden.push(item.id);
          localStorage.setItem("little-place-hidden-media", JSON.stringify(hidden));
        }
        await deleteMedia(item.id);
        const remaining = media.filter((entry) => entry.id !== item.id);
        localStorage.setItem("little-place-media-order", JSON.stringify(remaining.map((entry) => entry.id)));
        await refreshMedia();
        showToast("Removed from this browser preview.");
      }, `Remove ${item.name}`);
      row.append(title, actions);
      list.append(row);
    });
    if (musicItem) {
      const row = document.createElement("div");
      row.className = "studio-media-row";
      const title = document.createElement("span");
      title.className = "studio-media-name";
      title.textContent = `Music: ${musicItem.name || "Background music"}`;
      const actions = document.createElement("span");
      actions.className = "studio-media-actions";
      if (musicItem.blob) {
        addMediaAction(actions, "Download", () => {
          downloadBlob(musicItem.blob, exportFilename(musicItem, 0, "assets/music").split("/").pop());
        }, `Download ${musicItem.name}`);
        addMediaAction(actions, "Replace", () => {
          musicInput.click();
        }, "Replace background music");
        addMediaAction(actions, "Remove", async () => {
          await deleteMedia(musicItem.id);
          await refreshMedia();
          showToast("Removed from this browser preview.");
        }, "Remove background music");
      }
      row.append(title, actions);
      list.append(row);
    }
  };

  const moveMedia = async (id, direction) => {
    const next = [...media];
    const index = next.findIndex((item) => item.id === id);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= next.length) return;
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
    localStorage.setItem("little-place-media-order", JSON.stringify(next.map((item) => item.id)));
    await refreshMedia();
  };

  const exportMediaManifest = () => {
    const memories = media.map((item) => ({
      src: item.blob ? exportFilename(item, media.filter((entry) => entry.blob).findIndex((entry) => entry.id === item.id), "assets/memories") : item.src,
      type: item.type,
      caption: item.caption || "",
      ...(item.rotation ? { rotation: item.rotation } : {}),
    }));
    const content = window.STORY_CONTENT || {};
    const dates = readStoredJSON("little-place-dates", {});
    const manifest = {
      relationshipAnniversary: dates.relationship || content.relationshipAnniversary || "",
      friendshipAnniversary: dates.friendship || content.friendshipAnniversary || "",
      memories,
      music: musicItem
        ? musicItem.blob ? exportFilename(musicItem, 0, "assets/music") : musicItem.src
        : "",
    };
    downloadBlob(new Blob([`${JSON.stringify(manifest, null, 2)}\n`], { type: "application/json" }), "media-manifest.json");
    showToast("Manifest downloaded. Download browser files separately before publishing.");
  };

  const renderFilm = () => {
    const available = media.length > 0;
    filmEmpty.hidden = available;
    filmMedia.hidden = !available;
    filmCaption.hidden = !available;
    filmCounter.hidden = !available;
    filmPlay.disabled = !available;
    document.querySelector("#film-prev").disabled = !available;
    document.querySelector("#film-next").disabled = !available;
    if (!available) {
      filmMedia.replaceChildren();
      filmCaption.textContent = "";
      filmCounter.textContent = "";
      filmProgress.style.width = "0%";
      filmPlay.innerHTML = "<span aria-hidden=\"true\">▶</span> <span>Play the memories</span>";
      return;
    }
    movieIndex = Math.min(movieIndex, media.length - 1);
    const item = media[movieIndex];
    filmMedia.replaceChildren(mediaElement(item, "film-asset"));
    const video = filmMedia.querySelector("video");
    if (video) {
      video.muted = true;
      video.onended = () => nextMovie();
      video.onplay = () => {
        filmPlay.innerHTML = "<span aria-hidden=\"true\">Ⅱ</span> <span>Pause the memories</span>";
      };
      video.onpause = () => {
        filmPlay.innerHTML = "<span aria-hidden=\"true\">▶</span> <span>Play the memories</span>";
      };
    }
    filmCaption.textContent = item.caption || "A little moment";
    filmCounter.textContent = `${String(movieIndex + 1).padStart(2, "0")} / ${String(media.length).padStart(2, "0")}`;
    filmProgress.style.width = `${((movieIndex + 1) / media.length) * 100}%`;
  };

  const refreshMedia = async () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    const savedItems = await getAllMedia();
    const content = window.STORY_CONTENT || {};
    const savedMusic = savedItems.find((item) => item.type.startsWith("audio/"));
    musicItem = savedMusic || (content.music ? {
      id: "configured-music",
      name: content.music.split("/").pop(),
      type: "audio/mpeg",
      src: content.music,
    } : null);
    const savedMemories = savedItems.filter((item) => item.type.startsWith("image/") || item.type.startsWith("video/"));
    const savedIds = new Set(savedMemories.map((item) => item.id));
    const hiddenIds = new Set(readStoredJSON("little-place-hidden-media", []));
    const configuredMemories = (content.memories || []).map((item, index) => ({
      id: `configured-${index}`,
      name: item.src.split("/").pop(),
      src: item.src,
      type: item.type || (item.src.match(/\.mp4$/i) ? "video/mp4" : "image/jpeg"),
      caption: item.caption || "",
      rotation: item.rotation || 0,
      addedAt: item.addedAt || index,
      isConfigured: true,
    })).filter((item) => !hiddenIds.has(item.id) && !savedIds.has(item.id));
    media = orderMedia([...configuredMemories, ...savedMemories]);
    if (!media.length) {
      window.clearTimeout(movieTimer);
      movieTimer = undefined;
      moviePlaying = false;
    }
    renderTimeline();
    renderStudioMedia();
    renderFilm();
    const audio = document.querySelector("#background-music");
    const player = document.querySelector("#music-player");
    if (musicItem) {
      audio.src = makeMediaUrl(musicItem);
      audio.muted = true;
      player.hidden = false;
      document.querySelector("#music-toggle").textContent = "Play music";
      document.querySelector("#music-toggle").setAttribute("aria-pressed", "false");
    } else {
      audio.removeAttribute("src");
      player.hidden = true;
    }
  };

  const nextMovie = () => {
    window.clearTimeout(movieTimer);
    movieIndex = (movieIndex + 1) % media.length;
    renderFilm();
    if (!moviePlaying) return;
    if (media[movieIndex]?.type.startsWith("image/")) {
      filmPlay.innerHTML = "<span aria-hidden=\"true\">Ⅱ</span> <span>Pause the memories</span>";
      movieTimer = window.setTimeout(nextMovie, 5200);
    } else {
      const video = filmMedia.querySelector("video");
      if (video) video.play().catch(() => showToast("Press play on the video to start it."));
    }
  };

  const openLightbox = (index) => {
    lightboxIndex = index;
    renderLightbox();
    const box = document.querySelector("#lightbox");
    box.classList.add("is-open");
    box.setAttribute("aria-hidden", "false");
    document.body.classList.add("has-overlay");
    document.querySelector(".lightbox-close").focus();
  };

  const renderLightbox = () => {
    const item = media[lightboxIndex];
    if (!item) return;
    const target = document.querySelector("#lightbox-content");
    target.replaceChildren(mediaElement(item, "lightbox-asset"));
    document.querySelector("#lightbox-caption").textContent = item.caption || "A little moment";
  };

  const closeLightbox = () => {
    const box = document.querySelector("#lightbox");
    box.classList.remove("is-open");
    box.setAttribute("aria-hidden", "true");
    document.body.classList.remove("has-overlay");
  };

  const observeReveals = (scope = document) => {
    const elements = scope.querySelectorAll(".reveal:not(.is-visible)");
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    elements.forEach((element) => observer.observe(element));
  };

  const studio = document.querySelector("#studio");
  const toggleStudio = (open) => {
    studio.classList.toggle("is-open", open);
    studio.setAttribute("aria-hidden", String(!open));
    document.querySelector(".studio-trigger").setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("has-overlay", open || document.querySelector("#lightbox").classList.contains("is-open"));
    if (open) document.querySelector("#studio-title").focus?.();
  };

  document.querySelectorAll(".studio-trigger, .studio-open-inline").forEach((button) => {
    button.addEventListener("click", () => toggleStudio(true));
  });
  document.querySelectorAll("[data-close-studio]").forEach((button) => button.addEventListener("click", () => toggleStudio(false)));

  const uploadZone = document.querySelector("#upload-drop");
  uploadZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    uploadZone.classList.add("is-dragging");
  });
  uploadZone.addEventListener("dragleave", (event) => {
    if (!uploadZone.contains(event.relatedTarget)) uploadZone.classList.remove("is-dragging");
  });
  uploadZone.addEventListener("drop", (event) => {
    event.preventDefault();
    uploadZone.classList.remove("is-dragging");
    const files = Array.from(event.dataTransfer?.files || []).filter((file) => file.type.startsWith("image/") || file.type.startsWith("video/"));
    if (!files.length) {
      showToast("Drop image or video files here.");
      return;
    }
    const transfer = new DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    fileInput.files = transfer.files;
    memoryForm.requestSubmit();
  });

  memoryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const files = Array.from(fileInput.files || []);
    if (!files.length) {
      showToast("Choose at least one photo or video first.");
      return;
    }
    const caption = captionInput.value.trim();
    try {
      for (const [index, file] of files.entries()) {
        if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
          showToast(`Skipped unsupported file: ${file.name}`);
          continue;
        }
        await saveMedia({
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${index}`,
          name: file.name,
          type: file.type,
          caption: caption && files.length === 1 ? caption : "",
          rotation: 0,
          addedAt: Date.now() + index,
          blob: file,
        });
      }
      fileInput.value = "";
      captionInput.value = "";
      await refreshMedia();
      showToast("Added to your private browser preview.");
      toggleStudio(false);
    } catch (error) {
      console.error(error);
      showToast("Could not save these files. Try fewer or smaller files.");
    }
  });

  const saveMusicFile = async () => {
    const file = musicInput.files?.[0];
    if (!file) {
      showToast("Choose an audio file first.");
      return;
    }
    if (!file.type.startsWith("audio/")) {
      showToast("Choose an audio file supported by your browser.");
      return;
    }
    try {
      const existing = (await getAllMedia()).find((item) => item.type.startsWith("audio/"));
      if (existing) await deleteMedia(existing.id);
      await saveMedia({
        id: "preview-background-music",
        name: file.name,
        type: file.type,
        blob: file,
        addedAt: Date.now(),
      });
      musicInput.value = "";
      await refreshMedia();
      showToast("Music is ready. It will stay muted until you press play.");
    } catch (error) {
      console.error(error);
      showToast("Could not save this audio file in your browser.");
    }
  };
  document.querySelector("#save-music").addEventListener("click", saveMusicFile);
  musicInput.addEventListener("change", saveMusicFile);
  document.querySelector("#export-media").addEventListener("click", exportMediaManifest);

  document.querySelector("#save-dates").addEventListener("click", () => {
    const dates = {
      relationship: document.querySelector("#relationship-date").value,
      friendship: document.querySelector("#friendship-date").value,
    };
    localStorage.setItem("little-place-dates", JSON.stringify(dates));
    renderAnniversaries();
    showToast("Dates saved in this browser only.");
  });

  document.querySelector("#open-letter").addEventListener("click", () => {
    document.querySelector(".envelope").classList.add("is-open");
    window.setTimeout(() => document.querySelector("#story").scrollIntoView({ behavior: "smooth" }), 700);
  });
  document.querySelector("#open-letter-text").addEventListener("click", () => {
    document.querySelector("#open-letter").click();
  });

  document.querySelector("#film-play").addEventListener("click", () => {
    if (!media.length) return;
    const video = filmMedia.querySelector("video");
    if (video) {
      if (video.paused) {
        moviePlaying = true;
        video.play().catch(() => showToast("Your browser couldn't play this video."));
      } else {
        moviePlaying = false;
        video.pause();
      }
      return;
    }
    if (moviePlaying) {
      moviePlaying = false;
      window.clearTimeout(movieTimer);
      movieTimer = undefined;
      filmPlay.innerHTML = "<span aria-hidden=\"true\">▶</span> <span>Play the memories</span>";
    } else {
      moviePlaying = true;
      filmPlay.innerHTML = "<span aria-hidden=\"true\">Ⅱ</span> <span>Pause the memories</span>";
      movieTimer = window.setTimeout(nextMovie, 5200);
    }
  });
  document.querySelector("#film-next").addEventListener("click", nextMovie);
  document.querySelector("#film-prev").addEventListener("click", () => {
    window.clearTimeout(movieTimer);
    movieIndex = (movieIndex - 1 + media.length) % media.length;
    renderFilm();
    if (moviePlaying && media[movieIndex]?.type.startsWith("image/")) {
      filmPlay.innerHTML = "<span aria-hidden=\"true\">Ⅱ</span> <span>Pause the memories</span>";
      movieTimer = window.setTimeout(nextMovie, 5200);
    } else if (moviePlaying) {
      filmMedia.querySelector("video")?.play().catch(() => showToast("Press play on the video to start it."));
    }
  });

  document.querySelector(".lightbox-close").addEventListener("click", closeLightbox);
  document.querySelector(".lightbox-prev").addEventListener("click", () => {
    lightboxIndex = (lightboxIndex - 1 + media.length) % media.length;
    renderLightbox();
  });
  document.querySelector(".lightbox-next").addEventListener("click", () => {
    lightboxIndex = (lightboxIndex + 1) % media.length;
    renderLightbox();
  });
  document.querySelector("#lightbox").addEventListener("click", (event) => {
    if (event.target.id === "lightbox") closeLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeLightbox();
      toggleStudio(false);
    }
    if (!document.querySelector("#lightbox").classList.contains("is-open")) return;
    if (event.key === "ArrowRight" && media.length) {
      lightboxIndex = (lightboxIndex + 1) % media.length;
      renderLightbox();
    }
    if (event.key === "ArrowLeft" && media.length) {
      lightboxIndex = (lightboxIndex - 1 + media.length) % media.length;
      renderLightbox();
    }
  });

  const audio = document.querySelector("#background-music");
  const musicToggle = document.querySelector("#music-toggle");
  document.querySelector("#music-player").hidden = true;
  musicToggle.addEventListener("click", () => {
    if (!audio.src) {
      showToast("Add a music file in the assets folder to enable the player.");
      return;
    }
    if (audio.paused) {
      audio.muted = false;
      audio.play().then(() => {
        musicToggle.textContent = "Pause music";
        musicToggle.setAttribute("aria-pressed", "true");
      }).catch(() => showToast("Your browser couldn't play this audio."));
    } else {
      audio.pause();
      musicToggle.textContent = "Play music";
      musicToggle.setAttribute("aria-pressed", "false");
    }
  });

  const progressBar = document.querySelector(".reading-progress span");
  const updateScrollProgress = () => {
    const available = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.transform = `scaleX(${available > 0 ? window.scrollY / available : 0})`;
  };
  window.addEventListener("scroll", updateScrollProgress, { passive: true });

  const cursor = document.querySelector(".cursor-glow");
  if (window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.addEventListener("pointermove", (event) => {
      cursor.style.setProperty("--x", `${event.clientX}px`);
      cursor.style.setProperty("--y", `${event.clientY}px`);
      cursor.classList.add("cursor-active");
    }, { passive: true });
  } else {
    cursor.hidden = true;
  }

  document.querySelectorAll(".main-nav a, .wordmark, .back-to-top").forEach((link) => {
    link.addEventListener("click", () => {
      if (studio.classList.contains("is-open")) toggleStudio(false);
    });
  });

  renderStoryCopy();
  observeReveals();
  loadStudioDates();
  renderAnniversaries();
  openDB().then(async (connection) => {
    db = connection;
    await refreshMedia();
  }).catch((error) => {
    console.error(error);
    showToast("Local media storage isn't available in this browser.");
  });
})();
