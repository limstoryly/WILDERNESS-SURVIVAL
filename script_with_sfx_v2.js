"use strict";

// 현재 선택된 지도 크기
let WIDTH = 60;
let HEIGHT = 40;

// 플레이어 시작 위치와 계단 위치
let START = { x: 30, y: 20 };
let EXIT = { x: 54, y: 27 };

// 선택된 난이도
let selectedDifficulty = "normal";

// 게임 시작 여부
let gameStarted = false;

// 난이도별 지도 크기
const DIFFICULTIES = {
  easy: {
    width: 30,
    height: 20,
  },

  normal: {
    width: 42,
    height: 28,
  },

  hard: {
    width: 60,
    height: 40,
  },
};

// 난이도 적용 함수
function applyDifficulty(level) {
  const difficulty = DIFFICULTIES[level];

  if (!difficulty) return;

  selectedDifficulty = level;

  WIDTH = difficulty.width;
  HEIGHT = difficulty.height;

  // 플레이어는 지도 중앙에서 시작
  START = {
    x: Math.floor(WIDTH / 2),
    y: Math.floor(HEIGHT / 2),
  };

  // 기존 지도에서 계단이 있던 위치의 비율을 유지
  EXIT = {
    x: Math.round((WIDTH - 1) * 0.9),
    y: Math.round((HEIGHT - 1) * 0.675),
  };

  // 선택된 난이도 버튼 표시
  document.querySelectorAll("[data-difficulty]").forEach((button) => {
    const selected = button.dataset.difficulty === level;

    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

// 최초 기본 난이도는 보통
applyDifficulty("normal");
const DAY_TURNS = 28;
const NIGHT_TURNS = 20;
const CYCLE_TURNS = DAY_TURNS + NIGHT_TURNS;
const tileMap = document.getElementById("game-map");
// 휴식으로 얻는 추가 시야 효과
let restVisionTurns = 0;

// 지도 확대 / 축소 설정
let tileSize =
  Number.parseInt(
    getComputedStyle(tileMap).getPropertyValue("--tile-size"),
    10,
  ) || 36;

const MIN_TILE_SIZE = 20;
const MAX_TILE_SIZE = 60;
const TILE_SIZE_STEP = 4;

const state = {
  floor: "surface",
  depth: 1,
  maps: { surface: [], caves: [] },
  player: { ...START },
  turn: 0,
  health: 100,
  hunger: 74,
  thirst: 76,
  inventory: {
    berries: 2,
    water: 2,
    wood: 0,
    stone: 0,
    mushroom: 0,
    poisonMushroom: 0,
    crystal: 0,
    rareOre: 0,
    clothes: 0,
    torch: 0,
    pelt: 0,
    meat: 0,
    flare: 0,
  },
  acquired: {
    berries: true,
    water: true,
    wood: false,
    stone: false,
    mushroom: false,
    poisonMushroom: false,
    crystal: false,
    rareOre: false,
    clothes: false,
    torch: false,
    pelt: false,
    meat: false,
    flare: false,
  },
  clothesDurability: 100,
  clothesActions: 0,
  poisonTurns: 0,
  torchTurns: 0,
  flareTurns: 0,
  flarePosition: null,
  rabbits: [],
  rabbitActionCount: 0,
  fires: [],
  log: [],
  seed: 20260521,
  ended: false,
};

const tiles = {
  grass: { name: "풀밭", image: "" },
  tree: { name: "나무", image: "assets/tree.svg" },
  berry: { name: "열매 덤불", image: "assets/berries.svg" },
  water: { name: "샘물", image: "assets/water.svg" },
  stone: { name: "돌무더기", image: "assets/stone.svg" },
  crystal: { name: "크리스탈", image: "assets/crystal.svg" },
  ore: { name: "희귀 광석", image: "assets/ore.svg" },
  cave: { name: "동굴 바닥", image: "" },
  mushroomRed: { name: "붉은 버섯", image: "assets/mushroom-red.svg" },
  mushroomBlue: { name: "푸른 버섯", image: "assets/mushroom-blue.svg" },
  mushroomYellow: { name: "노란 버섯", image: "assets/mushroom-yellow.svg" },
  poisonPurple: {
    name: "독버섯 보라",
    image: "assets/mushroom-toxic-purple.svg",
  },
  poisonGreen: {
    name: "독버섯 녹색",
    image: "assets/mushroom-toxic-green.svg",
  },
  stairsDown: { name: "아래층 계단", image: "assets/stairs.svg" },
  stairsUp: { name: "위층 계단", image: "assets/stairs.svg" },
  clothes: { name: "방한 옷", image: "assets/clothes.svg" },
};

function random(seed) {
  let value = seed >>> 0;
  return function () {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function addLog(message) {
  state.log.unshift(message);
  state.log = state.log.slice(0, 6);
}

function createMaps() {
  const surfaceRandom = random(state.seed);
  state.maps.surface = Array.from({ length: HEIGHT }, () =>
    Array.from({ length: WIDTH }, () => {
      const roll = surfaceRandom();
      if (roll < 0.14) return { type: "tree", amount: 2 };
      if (roll < 0.2) return { type: "berry", amount: 2 };
      if (roll < 0.24) return { type: "water", amount: 2 };
      if (roll < 0.31) return { type: "stone", amount: 2 };
      return { type: "grass", amount: 0 };
    }),
  );

  for (let y = START.y - 2; y <= START.y + 2; y += 1) {
    for (let x = START.x - 2; x <= START.x + 2; x += 1) {
      state.maps.surface[y][x] = { type: "grass", amount: 0 };
    }
  }
  state.maps.surface[EXIT.y][EXIT.x] = {
    type: "stairsDown",
    amount: 1,
  };

  const crystalRandom = random(state.seed ^ 0x5c7a11);
  const crystals = [];
  while (crystals.length < 5) {
    const x = Math.floor(crystalRandom() * WIDTH);
    const y = Math.floor(crystalRandom() * HEIGHT);
    if (Math.abs(x - START.x) <= 2 && Math.abs(y - START.y) <= 2) continue;
    if (crystals.some((position) => position.x === x && position.y === y))
      continue;
    crystals.push({ x, y });
  }
  crystals.forEach((position) => {
    state.maps.surface[position.y][position.x] = { type: "crystal", amount: 1 };
  });

  const clothesRandom = random(state.seed ^ 0xc0a7);
  if (clothesRandom() < 0.03) {
    for (let tries = 0; tries < 100; tries += 1) {
      const x = Math.floor(clothesRandom() * WIDTH);
      const y = Math.floor(clothesRandom() * HEIGHT);
      if (Math.abs(x - START.x) <= 2 && Math.abs(y - START.y) <= 2) continue;
      if (state.maps.surface[y][x].type === "grass") {
        state.maps.surface[y][x] = { type: "clothes", amount: 1 };
        break;
      }
    }
  }

  state.maps.caves = [];

  const poisonTypes = ["poisonPurple", "poisonGreen"];

  for (let depth = 1; depth <= 10; depth += 1) {
    const caveRandom = random(731994 + depth * 1009);

    // 지하 1~6층은 기존 자원 생성 확률의 30%만 적용
    // 지하 7~10층은 기존 확률 유지
    const depthFactor = 1 - (0.9 * (depth - 1)) / 9;
    const resourceFactor = depth <= 6 ? depthFactor * 0.3 : depthFactor;

    const map = Array.from({ length: HEIGHT }, () =>
      Array.from({ length: WIDTH }, () => {
        // 물은 기존 자원 생성 확률과 별도로 판정
        // 지상과 동일하게 물 타일의 수량은 2
        if (caveRandom() < 0.04 * resourceFactor) {
          return { type: "water", amount: 2 };
        }

        const roll = caveRandom();

        if (roll < 0.13 * resourceFactor) {
          const mushroomRoll = caveRandom();

          if (mushroomRoll < 0.4) {
            return { type: poisonTypes[0], amount: 1 };
          }

          if (mushroomRoll < 0.55) {
            return { type: poisonTypes[1], amount: 1 };
          }

          const safe = ["mushroomRed", "mushroomBlue", "mushroomYellow"];

          return {
            type: safe[Math.floor(caveRandom() * safe.length)],
            amount: 1,
          };
        }

        if (roll < 0.22 * resourceFactor) {
          return { type: "crystal", amount: 1 };
        }

        if (roll < 0.031 * resourceFactor) {
          return { type: "ore", amount: 1 };
        }

        return { type: "cave", amount: 0 };
      }),
    );

    map[START.y][START.x] = { type: "stairsUp", amount: 1 };

    if (depth < 10) {
      map[EXIT.y][EXIT.x] = {
        type: "stairsDown",
        amount: 1,
      };
    }

    state.maps.caves.push(map);
  }
}

function currentMap() {
  return state.floor === "surface"
    ? state.maps.surface
    : state.maps.caves[state.depth - 1];
}

function tileAt(x, y) {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return null;
  return currentMap()[y][x];
}

function phase() {
  return state.turn % CYCLE_TURNS < DAY_TURNS ? "낮" : "밤";
}

function inRange(x, y, originX, originY, radius) {
  return (
    x >= originX - radius &&
    x <= originX + radius &&
    y >= originY - radius &&
    y <= originY + radius
  );
}

function hasLight(x, y) {
  if (state.torchTurns > 0 && inRange(x, y, state.player.x, state.player.y, 2))
    return true;
  if (
    state.flareTurns > 0 &&
    state.flarePosition &&
    inRange(x, y, state.flarePosition.x, state.flarePosition.y, 4)
  )
    return true;
  return state.fires.some(
    (fire) =>
      fire.floor === state.floor &&
      fire.depth === state.depth &&
      inRange(x, y, fire.x, fire.y, 2),
  );
}

function visibilityRadius() {
  const cycleTurn = state.turn % CYCLE_TURNS;
  const transitionTurns = 5;
  let radius;

  if (cycleTurn < DAY_TURNS) {
    const turnsUntilNight = DAY_TURNS - cycleTurn;

    if (turnsUntilNight <= transitionTurns) {
      const progress = (transitionTurns - turnsUntilNight) / transitionTurns;
      radius = 3 - progress * 2;
    } else {
      radius = 3;
    }
  } else {
    const turnsUntilDay = CYCLE_TURNS - cycleTurn;

    if (turnsUntilDay <= transitionTurns) {
      const progress = (transitionTurns - turnsUntilDay) / transitionTurns;
      radius = 1 + progress * 2;
    } else {
      radius = 1;
    }
  }

  return restVisionTurns > 0 ? radius * 1.3 : radius;
}

function isVisible(x, y) {
  if (hasLight(x, y)) return true;
  return inRange(x, y, state.player.x, state.player.y, visibilityRadius());
}

function spawnRabbits() {
  if (state.floor !== "surface") return;
  const randomValue = random(state.seed ^ 0xba7b17);
  state.rabbits = [];
  for (let count = 0; count < 8; count += 1) {
    let x;
    let y;
    do {
      x = 3 + Math.floor(randomValue() * (WIDTH - 6));
      y = 3 + Math.floor(randomValue() * (HEIGHT - 6));
    } while (
      Math.abs(x - state.player.x) < 5 ||
      Math.abs(y - state.player.y) < 5
    );
    state.rabbits.push({ x, y });
  }
}

function moveRabbits() {
  if (state.floor !== "surface") return;
  state.rabbitActionCount += 1;
  if (state.rabbitActionCount % 3 !== 0) return;
  const randomValue = random(state.seed + state.turn * 977);
  state.rabbits.forEach((rabbit) => {
    rabbit.x = Math.max(
      0,
      Math.min(WIDTH - 1, rabbit.x + Math.floor(randomValue() * 3) - 1),
    );
    rabbit.y = Math.max(
      0,
      Math.min(HEIGHT - 1, rabbit.y + Math.floor(randomValue() * 3) - 1),
    );
  });
}

function renderMap() {
  tileMap.innerHTML = "";
  tileMap.style.gridTemplateColumns = `repeat(${WIDTH}, var(--tile-size,36px))`;
  tileMap.style.gridTemplateRows = `repeat(${HEIGHT}, var(--tile-size,36px))`;
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const tile = tileAt(x, y);
      const player = state.player.x === x && state.player.y === y;
      const fire = state.fires.some(
        (item) =>
          item.floor === state.floor &&
          item.depth === state.depth &&
          item.x === x &&
          item.y === y,
      );
      const rabbit =
        state.floor === "surface"
          ? state.rabbits.find((item) => item.x === x && item.y === y)
          : null;
      const visible = isVisible(x, y);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `tile ${visible ? tile.type : "fog"}${player ? " player-tile" : ""}${fire ? " fire" : ""}${rabbit ? " rabbit" : ""}`;
      let image = player
        ? state.health <= 40
          ? "assets/player-bandaged.svg"
          : "assets/player.svg"
        : rabbit
          ? "assets/rabbit.svg"
          : fire
            ? "assets/fire.svg"
            : tiles[tile.type]?.image || "";
      if (visible && image) {
        const img = document.createElement("img");
        img.src = image;
        img.alt = player
          ? "생존자"
          : rabbit
            ? "토끼"
            : tiles[tile.type]?.name || "";
        button.appendChild(img);
      }
      button.addEventListener("click", () => moveTo(x, y));
      tileMap.appendChild(button);
    }
  }
  const tileGap = parseFloat(getComputedStyle(tileMap).columnGap) || 3;

  const tileStep = tileSize + tileGap;

  tileMap.scrollLeft = Math.max(
    0,
    state.player.x * tileStep - tileMap.clientWidth / 2,
  );

  tileMap.scrollTop = Math.max(
    0,
    state.player.y * tileStep - tileMap.clientHeight / 2,
  );
}

// 지도 크기 변경
function updateMapZoom() {
  tileMap.style.setProperty("--tile-size", `${tileSize}px`);

  document.getElementById("tile-size-label").textContent = `${tileSize}px`;

  // 현재 플레이어 위치가 지도 중앙에 오도록 다시 그리기
  renderMap();
}

// 모닥불이 설치된 구역 수 계산
function getFireVictoryCount() {
  const claimedZones = new Set();

  state.fires.forEach((fire) => {
    const zone = fire.floor === "surface" ? "surface" : `cave-${fire.depth}`;

    claimedZones.add(zone);
  });

  return claimedZones.size;
}

// 구역 확보 진행률 갱신
function updateFireVictoryProgress() {
  const count = getFireVictoryCount();
  const percent = Math.floor((count / 11) * 100);

  // 전체 진행률 표시
  const progress = document.getElementById("survival-progress");
  const progressLabel = document.getElementById("progress-label");

  if (progress) {
    progress.style.width = `${percent}%`;
  }

  if (progressLabel) {
    progressLabel.textContent = `전체 진행률 ${percent}%`;
  }

  // 모닥불 확보 현황 표시
  const fireProgress = document.getElementById("fire-victory-progress");
  const fireLabel = document.getElementById("fire-victory-label");

  if (fireProgress) {
    fireProgress.textContent = `${count}/11 구역 확보`;
  }

  if (fireLabel) {
    fireLabel.textContent =
      count >= 11
        ? "모든 구역을 확보했습니다!"
        : `남은 구역 ${11 - count}곳에 모닥불 설치`;
  }

  return count;
}

// 모든 구역 확보 시 승리
function checkFireVictory() {
  if (state.ended) return;

  const count = updateFireVictoryProgress();

  if (count >= 11) {
    winGame();
  }
}

function updateStatus() {
  document.getElementById("turn-count").textContent = `행동 ${state.turn}`;
  document.getElementById("time-of-day").textContent = phase();
  document.getElementById("day-count").textContent =
    `${Math.min(Math.floor(state.turn / CYCLE_TURNS) + 1, 100)}일 차`;
  document.getElementById("player-coordinates").textContent =
    `X:${state.player.x} Y:${state.player.y}`;
  document.getElementById("health-value").textContent = `${state.health}%`;
  document.getElementById("hunger-value").textContent = `${state.hunger}%`;
  document.getElementById("thirst-value").textContent = `${state.thirst}%`;
  document.getElementById("health-bar").style.width = `${state.health}%`;
  document.getElementById("hunger-bar").style.width = `${state.hunger}%`;
  document.getElementById("thirst-bar").style.width = `${state.thirst}%`;
  document.getElementById("floor-title").textContent =
    state.floor === "surface" ? "숲 속" : `동굴 ${state.depth}층`;
  document.getElementById("floor-label").textContent =
    state.floor === "surface" ? "지상" : `지하 ${state.depth}층`;

  [
    "berries",
    "water",
    "wood",
    "stone",
    "mushroom",
    "poisonMushroom",
    "crystal",
    "rareOre",
    "clothes",
    "torch",
    "pelt",
    "meat",
    "flare",
  ].forEach((key) => {
    const count = document.getElementById(`${key}-count`);
    if (count)
      count.textContent =
        key === "clothes" && state.inventory.clothes > 0
          ? `${Math.ceil(state.clothesDurability)}%`
          : state.inventory[key];
    const item = count?.closest("[data-inventory-key]");
    if (item) item.classList.toggle("hidden", !state.acquired[key]);
  });

  document.getElementById("event-log").innerHTML = state.log
    .map((entry) => `<p class="log-entry">${entry}</p>`)
    .join("");

  updateFireVictoryProgress();
}

function render() {
  renderMap();
  updateStatus();
}

function endGame() {
  if (state.ended) return;

  state.ended = true;
  document.getElementById("end-title").textContent = "생존 실패";
  document.getElementById("end-message").textContent =
    "체력이 0%가 되어 게임이 종료되었습니다.";
  document.getElementById("end-screen").classList.remove("hidden");

  saveGameRecord("failure");
}

function winGame() {
  if (state.ended) return;

  state.ended = true;

  document.getElementById("end-title").textContent = "생존 성공!";
  document.getElementById("end-message").textContent =
    "지상과 지하 10개 층의 모든 구역을 모닥불로 확보했습니다!";

  document.getElementById("end-screen").classList.remove("hidden");

  saveGameRecord("success");
}

function saveGameRecord(result) {
  // 기존 기록 불러오기
  const records = JSON.parse(
    localStorage.getItem("survivalGameRecords") || "[]",
  );

  // 새로운 기록 생성
  const record = {
    result: result,
    date: new Date().toLocaleString("ko-KR"),
    day: Math.floor(state.turn / CYCLE_TURNS) + 1,
    turn: state.turn,
  };

  // 최신 기록을 맨 앞에 추가
  records.unshift(record);

  // 최대 50개까지만 보관
  if (records.length > 50) {
    records.pop();
  }

  // 브라우저에 저장
  localStorage.setItem("survivalGameRecords", JSON.stringify(records));
}

function renderHistory(result = "success") {
  // 저장된 기록 불러오기
  const records = JSON.parse(
    localStorage.getItem("survivalGameRecords") || "[]",
  );

  // 선택한 결과에 해당하는 기록만 필터링
  const filteredRecords = records.filter((record) => record.result === result);

  const historyList = document.getElementById("history-list");

  if (!historyList) return;

  // 기록이 없는 경우
  if (filteredRecords.length === 0) {
    historyList.innerHTML = `
      <p class="history-empty">아직 기록이 없습니다.</p>
    `;
    return;
  }

  // 기록 출력
  historyList.innerHTML = filteredRecords
    .map(
      (record) => `
    <div class="history-item">
      <strong>${record.day}일 생존</strong>
      <span>행동 횟수: ${record.turn}</span>
      <small>${record.date}</small>
    </div>
  `,
    )
    .join("");
}

document.querySelectorAll("[data-history-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    const result = button.dataset.historyTab;

    // 선택된 탭 표시 변경
    document.querySelectorAll("[data-history-tab]").forEach((tab) => {
      tab.classList.toggle("active", tab === button);
    });

    // 해당 기록 출력
    renderHistory(result);
  });
});

function advanceTurn(isRest = false) {
  if (state.ended) return;

  const previousHealth = state.health;

  // 휴식 이후 다른 행동을 하면 추가 시야 효과 종료
  restVisionTurns = 0;

  state.turn += 1;
  moveRabbits();

  if (state.poisonTurns > 0) {
    state.hunger = Math.max(0, state.hunger - 7);
    state.thirst = Math.max(0, state.thirst - 10);
    state.poisonTurns -= 1;
    if (state.poisonTurns === 0) addLog("독버섯의 독 효과가 끝났습니다.");
  }

  if (state.inventory.clothes > 0) {
    state.clothesActions += 1;
    state.clothesDurability = Math.max(
      0,
      100 - (state.clothesActions / (300 * CYCLE_TURNS)) * 100,
    );
    if (state.clothesDurability <= 0) {
      state.inventory.clothes = 0;
      state.acquired.clothes = false;
      addLog("방한 옷이 내구도 0%가 되어 소모되었습니다.");
    }
  }

  if (state.torchTurns > 0) {
    state.torchTurns -= 1;
    if (state.torchTurns === 0) {
      state.inventory.torch = Math.max(0, state.inventory.torch - 1);
      addLog("횃불이 소모되었습니다.");
    }
  }

  if (state.flareTurns > 0) {
    state.flareTurns -= 1;
    if (state.flareTurns === 0) state.flarePosition = null;
  }

  if (state.turn % 2 === 0) state.thirst = Math.max(0, state.thirst - 3);
  if (state.turn % 3 === 0) state.hunger = Math.max(0, state.hunger - 3);

  if (state.hunger === 0) {
    state.health = Math.max(0, state.health - 5);
  }

  if (state.thirst === 0) {
    state.health = Math.max(0, state.health - 5);
  }

  // 밤에만 추위 피해 적용
  // 현재 층의 모닥불 근처에서는 추위 피해 없음
  if (
    phase() === "밤" &&
    !state.fires.some(
      (fire) =>
        fire.floor === state.floor &&
        fire.depth === state.depth &&
        inRange(state.player.x, state.player.y, fire.x, fire.y, 2),
    )
  ) {
    state.health = Math.max(
      0,
      state.health - (state.inventory.clothes > 0 ? 2 : 6),
    );
  }

  // 모닥불 근처 체력 회복
  if (
    state.fires.some(
      (fire) =>
        fire.floor === state.floor &&
        fire.depth === state.depth &&
        inRange(state.player.x, state.player.y, fire.x, fire.y, 2),
    )
  ) {
    state.health = Math.min(100, state.health + 5);
  }

  // 휴식 효과: 체력 5% 회복 및 다음 행동 전까지 시야 확대
  if (isRest) {
    state.health = Math.min(100, state.health + 5);
    restVisionTurns = 1;
  }

  if (state.health <= 0) {
    state.health = 0;
    playSound("death");
    endGame();
  }

  render();

  if (state.health < previousHealth) {
    if (state.health > 0) playSound("damage");
    document.body.classList.remove("damage-flash");
    void document.body.offsetWidth;
    document.body.classList.add("damage-flash");

    window.setTimeout(
      () => document.body.classList.remove("damage-flash"),
      600,
    );
  }
}

function moveTo(x, y) {
  if (
    state.ended ||
    Math.max(Math.abs(x - state.player.x), Math.abs(y - state.player.y)) !== 1
  )
    return;
  const tile = tileAt(x, y);
  if (!tile) return;
  if (tile.type === "stairsDown" || tile.type === "stairsUp") {
    const destination =
      state.floor === "surface"
        ? "지하 1층"
        : tile.type === "stairsUp" && state.depth === 1
          ? "지상"
          : tile.type === "stairsUp"
            ? `지하 ${state.depth - 1}층`
            : `지하 ${state.depth + 1}층`;
    if (!window.confirm(`현재 위치에서 ${destination}으로 이동하시겠습니까?`))
      return;
    if (state.floor === "surface") {
      state.floor = "cave";
      state.depth = 1;
      state.player = { ...START };
    } else if (tile.type === "stairsUp" && state.depth === 1) {
      state.floor = "surface";
      state.player = { ...EXIT };
      spawnRabbits();
    } else if (tile.type === "stairsUp") {
      state.depth -= 1;
      state.player = { ...EXIT };
    } else if (state.depth < 10) {
      state.depth += 1;
      state.player = { ...START };
    }
  } else {
    state.player = { x, y };
  }
  playSound(
    tile.type === "stairsDown" || tile.type === "stairsUp" ? "stairs" : "move",
  );
  advanceTurn();
}

function gather() {
  const rabbitIndex =
    state.floor === "surface"
      ? state.rabbits.findIndex(
          (rabbit) =>
            rabbit.x === state.player.x && rabbit.y === state.player.y,
        )
      : -1;
  if (rabbitIndex >= 0) {
    state.rabbits.splice(rabbitIndex, 1);
    state.inventory.pelt += 1;
    state.inventory.meat += 2;
    state.acquired.pelt = true;
    state.acquired.meat = true;
    addLog("토끼를 사냥했습니다.");
    playSound("rabbit");
    advanceTurn();
    return;
  }
  const tile = tileAt(state.player.x, state.player.y);
  if (
    !tile ||
    !tile.amount ||
    ["grass", "cave", "stairsDown", "stairsUp"].includes(tile.type)
  )
    return;
  const gains = {
    tree: "wood",
    berry: "berries",
    water: "water",
    stone: "stone",
    crystal: "crystal",
    ore: "rareOre",
    clothes: "clothes",
    mushroomRed: "mushroom",
    mushroomBlue: "mushroom",
    mushroomYellow: "mushroom",
    poisonPurple: "poisonMushroom",
    poisonGreen: "poisonMushroom",
  };
  const key = gains[tile.type];
  if (key) {
    state.inventory[key] += 1;
    state.acquired[key] = true;
  }
  tile.amount -= 1;
  if (tile.amount <= 0)
    tile.type = state.floor === "surface" ? "grass" : "cave";
  playSound("gather");
  advanceTurn();
}

function consumeItem(id) {
  if (id === "meat" && state.inventory.meat > 0) {
    state.inventory.meat -= 1;
    state.hunger = Math.min(100, state.hunger + 45);
    state.health = Math.min(100, state.health + 6);
  } else if (id === "berries" && state.inventory.berries > 0) {
    state.inventory.berries -= 1;
    state.hunger = Math.min(100, state.hunger + 28);
  } else if (id === "mushroom" && state.inventory.mushroom > 0) {
    state.inventory.mushroom -= 1;
    state.hunger = Math.min(100, state.hunger + 40);
    state.health = Math.min(100, state.health + 4);
  } else if (id === "poisonMushroom" && state.inventory.poisonMushroom > 0) {
    state.inventory.poisonMushroom -= 1;
    state.health = Math.max(0, state.health - 10);
    state.poisonTurns = 5;
    addLog("독버섯을 먹었습니다.");
    playSound("damage");
  } else if (id === "water" && state.inventory.water > 0) {
    state.inventory.water -= 1;
    state.thirst = Math.min(100, state.thirst + 34);
  } else return;
  playSound(id === "water" ? "drink" : "eat");
  advanceTurn();
}

function openConsume(type) {
  const screen = document.getElementById("consume-screen");
  const list = document.getElementById("consume-list");
  document.getElementById("consume-title").textContent =
    type === "food" ? "음식 선택" : "물 선택";
  const options =
    type === "food"
      ? [
          ["meat", "고기", "assets/meat.svg", state.inventory.meat],
          ["berries", "열매", "assets/berries.svg", state.inventory.berries],
          [
            "mushroom",
            "버섯",
            "assets/mushroom-red.svg",
            state.inventory.mushroom,
          ],
          [
            "poisonMushroom",
            "독버섯",
            "assets/mushroom-toxic-purple.svg",
            state.inventory.poisonMushroom,
          ],
        ]
      : [["water", "물", "assets/water.svg", state.inventory.water]];
  list.innerHTML = options
    .map(
      (option) =>
        `<div class="inventory-modal-row"><img src="${option[2]}" alt="${option[1]}"><div><strong>${option[1]} ×${option[3]}</strong></div><button data-consume="${option[0]}" ${option[3] > 0 ? "" : "disabled"}>사용</button></div>`,
    )
    .join("");
  list.querySelectorAll("[data-consume]").forEach((button) =>
    button.addEventListener("click", () => {
      consumeItem(button.dataset.consume);
      screen.classList.add("hidden");
    }),
  );
  screen.classList.remove("hidden");
}

function repairClothes() {
  if (
    state.inventory.clothes < 1 ||
    state.inventory.pelt < 1 ||
    state.clothesDurability >= 100
  )
    return;
  if (
    !window.confirm(
      "방한 옷 수선 안내: 모피 1개를 소모하고 3턴을 소비해 내구도를 30% 회복합니다.",
    )
  )
    return;
  state.inventory.pelt -= 1;
  state.clothesDurability = Math.min(100, state.clothesDurability + 30);
  playSound("craft");
  for (let index = 0; index < 3; index += 1) advanceTurn();
}

const recipes = [
  {
    id: "campfire",
    name: "모닥불",
    image: "assets/fire.svg",
    cost: { wood: 3, stone: 2 },
    desc: "모닥불 생성",
  },
  {
    id: "clothes",
    name: "방한 옷",
    image: "assets/clothes.svg",
    cost: { pelt: 3, wood: 1 },
    desc: "내구도 100%",
  },
  {
    id: "torch",
    name: "횃불",
    image: "assets/torch.svg",
    cost: { wood: 1, crystal: 1 },
    desc: "20턴 유지",
  },
  {
    id: "flare",
    name: "조명탄",
    image: "assets/flare.svg",
    cost: { crystal: 3, rareOre: 1 },
    desc: "7턴 9x9 조명",
  },
];

function renderCraftList() {
  const craftList = document.getElementById("craft-list");
  if (!craftList) return;
  craftList.innerHTML = recipes
    .map((recipe) => {
      const canCraft = Object.entries(recipe.cost).every(
        ([key, amount]) => state.inventory[key] >= amount,
      );
      const costText = Object.entries(recipe.cost)
        .map(([key, amount]) => `${key}:${amount}`)
        .join(" ");
      return `<div class="craft-row"><span class="craft-icon"><img src="${recipe.image}" alt="${recipe.name}"></span><div><strong>${recipe.name}</strong><small>${recipe.desc}<br>${costText}</small></div><button data-craft="${recipe.id}" ${canCraft ? "" : "disabled"}>제작</button></div>`;
    })
    .join("");
  craftList
    .querySelectorAll("[data-craft]")
    .forEach((button) =>
      button.addEventListener("click", () => craftRecipe(button.dataset.craft)),
    );
}

function craftRecipe(id) {
  const recipe = recipes.find((item) => item.id === id);
  if (!recipe) return;
  if (
    !Object.entries(recipe.cost).every(
      ([key, amount]) => state.inventory[key] >= amount,
    )
  )
    return;
  Object.entries(recipe.cost).forEach(
    ([key, amount]) => (state.inventory[key] -= amount),
  );
  if (id === "campfire")
    state.fires.push({
      x: state.player.x,
      y: state.player.y,
      floor: state.floor,
      depth: state.depth,
    });
  if (id === "clothes") {
    state.inventory.clothes += 1;
    state.acquired.clothes = true;
    state.clothesDurability = 100;
    state.clothesActions = 0;
  }
  if (id === "torch") {
    state.inventory.torch += 1;
    state.acquired.torch = true;
  }
  if (id === "flare") {
    state.inventory.flare += 1;
    state.acquired.flare = true;
  }
  playSound(id === "campfire" ? "fire" : "craft");
  advanceTurn();
  checkFireVictory();
  renderCraftList();
}

let audioContext = null;
let musicGain = null;
let effectsGain = null;
let musicTimer = null;
let musicStep = 0;
let musicPlaying = false;

function getAudioContext() {
  if (audioContext) return audioContext;
  if (!window.AudioContext)
    throw new Error("이 브라우저는 Web Audio API를 지원하지 않습니다.");

  audioContext = new window.AudioContext();
  const masterGain = audioContext.createGain();
  masterGain.gain.value = 0.7;
  masterGain.connect(audioContext.destination);

  musicGain = audioContext.createGain();
  musicGain.gain.value = 0.34;
  musicGain.connect(masterGain);

  effectsGain = audioContext.createGain();
  effectsGain.gain.value = 0.55;
  effectsGain.connect(masterGain);
  return audioContext;
}

function showAudioError(error) {
  console.error("오디오를 초기화하지 못했습니다.", error);
  musicPlaying = false;
  stopMusic();
  updateMusicButton("오디오 오류", "오디오를 초기화하지 못했습니다.");
}

function ensureAudio() {
  let context;
  try {
    context = getAudioContext();
  } catch (error) {
    showAudioError(error);
    return Promise.resolve(false);
  }
  if (context.state === "running") return Promise.resolve(true);
  return context
    .resume()
    .then(() => true)
    .catch((error) => {
      showAudioError(error);
      return false;
    });
}

function playTone(frequency, duration, volume, type, destination) {
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  const now = audioContext.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(volume, now + 0.025);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(envelope);
  envelope.connect(destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playSound(name) {
  const sounds = {
    move: [[330, 0.09, 0.16, "triangle", 0]],
    gather: [
      [520, 0.12, 0.2, "triangle", 0],
      [780, 0.18, 0.16, "sine", 0.07],
    ],
    eat: [
      [440, 0.14, 0.16, "triangle", 0],
      [554, 0.16, 0.14, "sine", 0.1],
    ],
    drink: [
      [660, 0.11, 0.15, "sine", 0],
      [880, 0.18, 0.12, "sine", 0.09],
    ],
    craft: [
      [392, 0.2, 0.18, "triangle", 0],
      [587, 0.24, 0.16, "triangle", 0.12],
    ],
    damage: [[165, 0.28, 0.24, "sawtooth", 0]],
    rabbit: [
      [240, 0.09, 0.18, "triangle", 0],
      [180, 0.16, 0.2, "sawtooth", 0.08],
    ],
    fire: [
      [220, 0.16, 0.16, "triangle", 0],
      [330, 0.2, 0.18, "sine", 0.1],
      [440, 0.24, 0.14, "sine", 0.22],
    ],
    torch: [[520, 0.2, 0.14, "triangle", 0]],
    flare: [
      [700, 0.12, 0.18, "sawtooth", 0],
      [980, 0.28, 0.16, "sine", 0.1],
    ],
    rest: [[260, 0.32, 0.1, "sine", 0]],
    stairs: [
      [330, 0.13, 0.15, "triangle", 0],
      [220, 0.2, 0.13, "triangle", 0.12],
    ],
    death: [
      [220, 0.22, 0.2, "sawtooth", 0],
      [165, 0.4, 0.22, "sawtooth", 0.2],
    ],
  };
  const notes = sounds[name];
  if (!notes) return;
  ensureAudio().then((ready) => {
    if (!ready) return;
    notes.forEach(([frequency, duration, volume, type, delay]) => {
      window.setTimeout(
        () => playTone(frequency, duration, volume, type, effectsGain),
        delay * 1000,
      );
    });
  });
}

function playMusicStep() {
  const surfaceNotes = [
    261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23,
  ];
  const caveNotes = [
    220, 261.63, 329.63, 261.63, 246.94, 293.66, 369.99, 293.66,
  ];
  const notes = state.floor === "cave" ? caveNotes : surfaceNotes;
  const note = notes[musicStep % notes.length];
  playTone(note, 0.42, 0.2, "triangle", musicGain);
  if (musicStep % 4 === 0) playTone(note / 2, 1.45, 0.13, "sine", musicGain);
  musicStep += 1;
}

function startMusic() {
  if (!musicPlaying || musicTimer !== null) return;
  musicStep = 0;
  playMusicStep();
  musicTimer = window.setInterval(playMusicStep, 480);
}

function stopMusic() {
  if (musicTimer === null) return;
  window.clearInterval(musicTimer);
  musicTimer = null;
}

function updateMusicButton(label, title) {
  const button = document.getElementById("music-button");
  button.setAttribute("aria-pressed", String(musicPlaying));
  button.title = title || (musicPlaying ? "BGM 일시정지" : "BGM 켜기");
  document.getElementById("music-label").textContent =
    label || (musicPlaying ? "일시정지" : "BGM 켜기");
}

function toggleMusic() {
  musicPlaying = !musicPlaying;
  updateMusicButton();
  if (!musicPlaying) {
    stopMusic();
    return;
  }
  ensureAudio().then((ready) => {
    if (ready && musicPlaying) startMusic();
  });
}

function openInventory() {
  const list = document.getElementById("inventory-list");
  const items = [
    ["berries", "열매", "assets/berries.svg", "섭취"],
    ["water", "물", "assets/water.svg", "마시기"],
    ["meat", "고기", "assets/meat.svg", "섭취"],
    ["mushroom", "버섯", "assets/mushroom-red.svg", "섭취"],
    ["poisonMushroom", "독버섯", "assets/mushroom-toxic-purple.svg", "섭취"],
    ["pelt", "모피", "assets/pelt.svg", "-"],
    ["crystal", "크리스탈", "assets/crystal.svg", "-"],
    ["rareOre", "희귀 광석", "assets/ore.svg", "-"],
    ["clothes", "방한 옷", "assets/clothes.svg", "수선"],
    ["torch", "횃불", "assets/torch.svg", "사용"],
    ["flare", "조명탄", "assets/flare.svg", "사용"],
  ];
  list.innerHTML = items
    .filter((item) => state.acquired[item[0]])
    .map(
      (item) =>
        `<div class="inventory-modal-row"><img src="${item[2]}" alt="${item[1]}"><div><strong>${item[1]} ×${state.inventory[item[0]]}</strong></div><button data-inventory-item="${item[0]}" ${item[3] === "-" ? "disabled" : ""}>${item[3]}</button></div>`,
    )
    .join("");
  list.querySelectorAll("[data-inventory-item]").forEach((button) =>
    button.addEventListener("click", () => {
      const id = button.dataset.inventoryItem;
      if (id === "clothes") repairClothes();
      else if (id === "torch" && state.inventory.torch > 0) {
        state.torchTurns = 20;
        playSound("torch");
        advanceTurn();
      } else if (id === "flare" && state.inventory.flare > 0) {
        state.inventory.flare -= 1;
        state.flareTurns = 7;
        state.flarePosition = { x: state.player.x, y: state.player.y };
        playSound("flare");
        advanceTurn();
        checkFireVictory();
      } else consumeItem(id);
    }),
  );
  document.getElementById("inventory-screen").classList.remove("hidden");
}

function restart() {
  // 게임 화면 표시
  gameStarted = true;

  document.getElementById("start-screen").classList.add("hidden");
  document.querySelector(".game-shell").classList.remove("hidden");

  // 도움말과 종료 화면 닫기
  document.getElementById("help-screen").classList.add("hidden");
  document.getElementById("end-screen").classList.add("hidden");

  state.seed = (Date.now() ^ 0xa5a5a5a5) >>> 0;
  state.floor = "surface";
  state.depth = 1;
  state.player = { ...START };
  state.turn = 0;
  state.ended = false;
  document.getElementById("end-screen").classList.add("hidden");
  state.health = 100;
  state.hunger = 74;
  state.thirst = 76;
  state.inventory = {
    berries: 2,
    water: 2,
    wood: 0,
    stone: 0,
    mushroom: 0,
    poisonMushroom: 0,
    crystal: 0,
    rareOre: 0,
    clothes: 0,
    torch: 0,
    pelt: 0,
    meat: 0,
    flare: 0,
  };
  state.acquired = {
    berries: true,
    water: true,
    wood: false,
    stone: false,
    mushroom: false,
    poisonMushroom: false,
    crystal: false,
    rareOre: false,
    clothes: false,
    torch: false,
    pelt: false,
    meat: false,
    flare: false,
  };
  state.clothesDurability = 100;
  state.clothesActions = 0;
  state.poisonTurns = 0;
  state.torchTurns = 0;
  state.flareTurns = 0;
  state.flarePosition = null;
  state.fires = [];
  state.log = [];
  createMaps();
  spawnRabbits();
  state.rabbitActionCount = 0;

  render();
}

document
  .getElementById("eat-button")
  .addEventListener("click", () => openConsume("food"));
document
  .getElementById("drink-button")
  .addEventListener("click", () => openConsume("water"));
document.getElementById("gather-button").addEventListener("click", gather);
document.getElementById("campfire-button").addEventListener("click", () => {
  if (state.inventory.wood < 3 || state.inventory.stone < 2) return;
  state.inventory.wood -= 3;
  state.inventory.stone -= 2;
  state.fires.push({
    x: state.player.x,
    y: state.player.y,
    floor: state.floor,
    depth: state.depth,
  });
  playSound("fire");
  advanceTurn();
});

document.getElementById("restart-button").addEventListener("click", restart);
document.getElementById("help-button").addEventListener("click", () => {
  document.getElementById("help-screen").classList.toggle("hidden");
});
document
  .getElementById("inventory-close")
  .addEventListener("click", () =>
    document.getElementById("inventory-screen").classList.add("hidden"),
  );
document
  .getElementById("consume-close")
  .addEventListener("click", () =>
    document.getElementById("consume-screen").classList.add("hidden"),
  );
document
  .getElementById("help-close")
  .addEventListener("click", () =>
    document.getElementById("help-screen").classList.add("hidden"),
  );
document
  .getElementById("craft-close")
  .addEventListener("click", () =>
    document.getElementById("craft-screen").classList.add("hidden"),
  );
document.getElementById("music-button").addEventListener("click", toggleMusic);
// 패널 접기 / 펼치기
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-panel-toggle]");

  // 접기 버튼이 아니라면 종료
  if (!button) return;

  // 버튼이 지정한 대상 찾기
  const targetId = button.dataset.panelToggle;
  const target = document.getElementById(targetId);

  if (!target) return;

  // hidden 클래스를 추가하거나 제거
  const isCollapsed = target.classList.toggle("hidden");

  // 버튼 모양과 접근성 정보 갱신
  button.textContent = isCollapsed ? "+" : "−";
  button.setAttribute("aria-expanded", String(!isCollapsed));

  const panelName = button
    .getAttribute("aria-label")
    .replace(/ (접기|펼치기)$/, "");

  button.setAttribute(
    "aria-label",
    `${panelName} ${isCollapsed ? "펼치기" : "접기"}`,
  );
});

// 지도 축소 버튼
document.getElementById("tile-size-down").addEventListener("click", () => {
  tileSize = Math.max(MIN_TILE_SIZE, tileSize - TILE_SIZE_STEP);

  updateMapZoom();
});

// 지도 확대 버튼
document.getElementById("tile-size-up").addEventListener("click", () => {
  tileSize = Math.min(MAX_TILE_SIZE, tileSize + TILE_SIZE_STEP);

  updateMapZoom();
});

// 난이도 선택 버튼
document.querySelectorAll("[data-difficulty]").forEach((button) => {
  button.addEventListener("click", () => {
    applyDifficulty(button.dataset.difficulty);
  });
});

// 게임 시작 버튼
document.getElementById("start-button").addEventListener("click", restart);

// 게임 방법 버튼
document.getElementById("start-guide-button").addEventListener("click", () => {
  document.getElementById("help-screen").classList.remove("hidden");
});

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();

  if (event.key === "Escape") {
    document
      .querySelectorAll(".item-screen, .craft-screen, .help-screen")
      .forEach((element) => element.classList.add("hidden"));
    event.preventDefault();
    return;
  }
  // 게임 시작 전에는 게임 조작을 차단
  if (!gameStarted) return;

  if (event.key === "Tab") {
    event.preventDefault();
    const craftScreen = document.getElementById("craft-screen");
    craftScreen.classList.toggle("hidden");
    if (!craftScreen.classList.contains("hidden")) renderCraftList();
    return;
  }
  if (key === "i") {
    event.preventDefault();

    const inventoryScreen = document.getElementById("inventory-screen");

    if (inventoryScreen.classList.contains("hidden")) {
      openInventory();
    } else {
      inventoryScreen.classList.add("hidden");
    }

    return;
  }
  // Q: 음식 선택창 열기 / 닫기
  if (key === "q") {
    event.preventDefault();

    const screen = document.getElementById("consume-screen");

    if (!screen.classList.contains("hidden")) {
      if (
        document.getElementById("consume-title").textContent === "음식 선택"
      ) {
        screen.classList.add("hidden");
      }
      return;
    }

    if (
      !document.querySelector(
        ".item-screen:not(.hidden), .craft-screen:not(.hidden), .help-screen:not(.hidden)",
      )
    ) {
      openConsume("food");
    }
    return;
  }

  // R: 물 선택창 열기 / 닫기
  if (key === "r") {
    event.preventDefault();

    const screen = document.getElementById("consume-screen");

    if (!screen.classList.contains("hidden")) {
      if (document.getElementById("consume-title").textContent === "물 선택") {
        screen.classList.add("hidden");
      }
      return;
    }

    if (
      !document.querySelector(
        ".item-screen:not(.hidden), .craft-screen:not(.hidden), .help-screen:not(.hidden)",
      )
    ) {
      openConsume("water");
    }
    return;
  }

  // T: 도움말 열기 / 닫기
  if (key === "t") {
    event.preventDefault();

    const helpScreen = document.getElementById("help-screen");
    helpScreen.classList.toggle("hidden");

    return;
  }

  if (
    document.querySelector(
      ".item-screen:not(.hidden), .craft-screen:not(.hidden), .help-screen:not(.hidden)",
    )
  ) {
    return;
  }

  if (event.key === "/") {
    event.preventDefault();
    document.getElementById("help-screen").classList.toggle("hidden");
    return;
  }
  if (event.key === ";") {
    event.preventDefault();
    toggleMusic();
    return;
  }
  if (key === "e") {
    event.preventDefault();
    gather();
    return;
  }
  if (key === "c") {
    event.preventDefault();
    document.getElementById("campfire-button").click();
    return;
  }
  if (event.key === " ") {
    event.preventDefault();
    if (!event.repeat) advanceTurn();
    return;
  }
  const moves = {
    w: [0, -1],
    s: [0, 1],
    a: [-1, 0],
    d: [1, 0],
    arrowup: [0, -1],
    arrowdown: [0, 1],
    arrowleft: [-1, 0],
    arrowright: [1, 0],
  };
  if (moves[key]) {
    event.preventDefault();
    const move = moves[key];
    moveTo(state.player.x + move[0], state.player.y + move[1]);
  }
});

renderHistory("success");
