document.addEventListener("DOMContentLoaded", () => {
  // ====== 시간 설정 (여기 숫자만 바꾸면 됨) ======
  // 노란색(예약됨) 상태 유지 시간 (초)
  const EXPIRE_AFTER_SECONDS = 30;
  // 빨간색 상태로 바뀐 뒤, 자동 리셋까지 걸리는 시간 (초)
  const RESET_AFTER_SECONDS = 40;

  const EXPIRE_AFTER_MS = EXPIRE_AFTER_SECONDS * 1000;
  const RESET_AFTER_MS = RESET_AFTER_SECONDS * 1000;
  // ============================================

  const STORAGE_KEY = "practice_rooms_state_v1";
  const DISABLED_ROOMS = ["1", "2", "10"]; // 🔒 여기 방들은 클릭 불가

  const rooms = document.querySelectorAll(".room");
  const roomTimers = {}; // 방별 타이머 저장용
  let state = loadState(); // { [roomNumber]: { name, startTimeText, createdAt } }

  // -------- localStorage 핸들러 --------
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return {};
      return parsed;
    } catch (e) {
      return {};
    }
  }

  function saveState(nextState) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (e) {
      // 저장 실패해도 앱은 그냥 동작하게 둠
    }
  }

  // -------- 방 클릭 / X 버튼 설정 --------
  rooms.forEach((room) => {
    const roomNumber = room.getAttribute("data-room");
    const clearBtn = room.querySelector(".room-clear");

    // 1, 2, 10번 방: 비활성화 (클릭 불가)
    if (DISABLED_ROOMS.includes(roomNumber)) {
      room.classList.add("disabled"); // CSS에서 시각적으로 잠금 표시

      // 혹시 예전에 저장된 기록이 있으면 지우기
      if (state[roomNumber]) {
        delete state[roomNumber];
        saveState(state);
      }
      return; // 이 방에는 클릭/타이머 이벤트 안 걸기
    }

    // === 일반 방들만 아래 로직 적용 ===

    // 방 클릭 → 이름 입력 팝업
    room.addEventListener("click", (event) => {
      // X 버튼 눌렀을 때는 여기 타지 않게
      if (event.target === clearBtn) return;

      const currentName = room.querySelector(".room-name").textContent.trim();
      const input = window.prompt("이름을 입력하세요", currentName || "");

      // 취소 누르면 아무 것도 안 함
      if (input === null) return;

      const name = input.trim();

      if (name === "") {
        // 빈 문자열이면 예약 삭제
        clearBooking(room);
      } else {
        saveBooking(room, name);
      }
    });

    // X 버튼 → 해당 방 바로 리셋
    clearBtn.addEventListener("click", (event) => {
      event.stopPropagation(); // 방 클릭 이벤트 막기
      clearBooking(room);
    });
  });

  // -------- 예약 저장 / 삭제 / 타이머 --------

  function saveBooking(roomEl, name) {
    const roomNumber = roomEl.getAttribute("data-room");
    const nameEl = roomEl.querySelector(".room-name");
    const timeEl = roomEl.querySelector(".room-time");

    nameEl.textContent = name;

    // 현재 시간 HH:MM
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const timeText = `${hh}:${mm} ~`;
    timeEl.textContent = timeText;

    roomEl.classList.add("has-value");

    // 상태 저장 (localStorage)
    state[roomNumber] = {
      name,
      startTimeText: timeText,
      createdAt: Date.now(),
    };
    saveState(state);

    // 타이머 설정
    resetRoomTimer(roomNumber, roomEl);
  }

  function clearBooking(roomEl) {
    const roomNumber = roomEl.getAttribute("data-room");

    roomEl.querySelector(".room-name").textContent = "";
    roomEl.querySelector(".room-time").textContent = "";
    roomEl.classList.remove("has-value");

    clearRoomTimer(roomNumber, roomEl);

    // 상태에서도 제거
    delete state[roomNumber];
    saveState(state);
  }

  function resetRoomTimer(roomNumber, roomEl) {
    // 기존 타이머/색상 제거
    clearRoomTimer(roomNumber, roomEl);

    const info = state[roomNumber];
    if (!info) return; // 상태가 없으면 타이머 필요 없음

    const createdAt = info.createdAt;
    const now = Date.now();
    const elapsed = now - createdAt;

    // 완전히 수명 다한 경우 (노랑 + 빨강 둘 다 끝난 시점)
    if (elapsed >= EXPIRE_AFTER_MS + RESET_AFTER_MS) {
      clearBooking(roomEl);
      return;
    }

    let timers = {};

    // 아직 노랑 단계면: 남은 시간만큼 있다가 빨강으로
    if (elapsed < EXPIRE_AFTER_MS) {
      const remainingExpire = EXPIRE_AFTER_MS - elapsed;

      roomEl.classList.add("occupied");
      roomEl.classList.remove("expired");

      timers.expireTimeout = setTimeout(() => {
        roomEl.classList.remove("occupied");
        roomEl.classList.add("expired");

        const now2 = Date.now();
        const elapsed2 = now2 - createdAt;
        let remainingReset = EXPIRE_AFTER_MS + RESET_AFTER_MS - elapsed2;
        if (remainingReset < 0) remainingReset = 0;

        timers.resetTimeout = setTimeout(() => {
          // 자동 리셋
          clearBooking(roomEl);
        }, remainingReset);
      }, remainingExpire);
    } else {
      // 이미 빨간 상태여야 하는 시간
      roomEl.classList.remove("occupied");
      roomEl.classList.add("expired");

      const remainingReset =
        EXPIRE_AFTER_MS + RESET_AFTER_MS - elapsed;

      timers.resetTimeout = setTimeout(() => {
        clearBooking(roomEl);
      }, remainingReset);
    }

    roomTimers[roomNumber] = timers;
  }

  function clearRoomTimer(roomNumber, roomEl) {
    const timers = roomTimers[roomNumber];
    if (timers) {
      if (timers.expireTimeout) clearTimeout(timers.expireTimeout);
      if (timers.resetTimeout) clearTimeout(timers.resetTimeout);
      delete roomTimers[roomNumber];
    }
    roomEl.classList.remove("occupied", "expired");
  }

  // -------- 페이지 처음 켜질 때, 저장된 상태 복구 --------

  function restoreFromState() {
    const now = Date.now();

    Object.entries(state).forEach(([roomNumber, info]) => {
      // 비활성화 방(1, 2, 10)은 상태 복구/적용 안 함
      if (DISABLED_ROOMS.includes(roomNumber)) {
        delete state[roomNumber];
        saveState(state);
        return;
      }

      const roomEl = document.querySelector(
        `.room[data-room="${roomNumber}"]`
      );
      if (!roomEl) return;

      const { name, startTimeText, createdAt } = info;
      const elapsed = now - createdAt;

      // 완전히 수명 다한 경우 → 그냥 지움
      if (elapsed >= EXPIRE_AFTER_MS + RESET_AFTER_MS) {
        clearBooking(roomEl); // state에서도 같이 지워짐
        return;
      }

      // 화면에 이름 / 시간 복원
      roomEl.querySelector(".room-name").textContent = name;
      roomEl.querySelector(".room-time").textContent = startTimeText;
      roomEl.classList.add("has-value");

      // 적절한 색과 타이머 재설정
      resetRoomTimer(roomNumber, roomEl);
    });
  }

  // 실제 복구 실행
  restoreFromState();
});
