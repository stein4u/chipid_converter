// 헥사 문자열을 정리 (공백 제거, 0x 제거, 대문자)
function normalizeHex(input) {
  if (!input) return "";
  let s = input.trim();
  if (s.startsWith("0x") || s.startsWith("0X")) {
    s = s.slice(2);
  }
  s = s.replace(/\s+/g, "");
  return s.toUpperCase();
}

// 64비트 이진 문자열로 변환 (부족하면 상위 0 패딩)
function hexTo64BitBinary(hexStr) {
  if (!/^[0-9A-F]*$/.test(hexStr)) {
    throw new Error("헥사 값에 0~9, A~F 이외의 문자가 포함되어 있습니다.");
  }
  if (hexStr.length === 0) {
    throw new Error("헥사 값을 입력하세요.");
  }
  if (hexStr.length > 16) {
    throw new Error("최대 16자리(64비트) 헥사까지만 허용됩니다.");
  }

  let padded = hexStr.padStart(16, "0");

  let bin = "";
  for (let i = 0; i < padded.length; i++) {
    const nibble = parseInt(padded[i], 16).toString(2).padStart(4, "0");
    bin += nibble;
  }
  return bin;
}

// 64비트 전체를 역순으로 뒤집기
function reverseBits64(bin64) {
  if (bin64.length !== 64) {
    throw new Error("내부 오류: 64비트 이진 문자열이 아닙니다.");
  }
  return bin64.split("").reverse().join("");
}

// 4비트 그룹으로 공백 구분
function groupBits(bin, groupSize = 4) {
  const chunks = [];
  for (let i = 0; i < bin.length; i += groupSize) {
    chunks.push(bin.slice(i, i + groupSize));
  }
  return chunks.join(" ");
}

// LOTID 10진 → 36진 4글자 (0-9, A-Z), 초과 시 하위 4자리 사용
function lotIdToBase36Code(lotIdDecimal) {
  let base36 = lotIdDecimal.toString(36).toUpperCase();
  if (base36.length < 4) {
    base36 = base36.padStart(4, "0");
  } else if (base36.length > 4) {
    // 상위 자릿수는 버리고 하위 4자만 사용
    base36 = base36.slice(-4);
  }
  return base36;
}

// FAB 3비트 매핑
function mapFab(bits3) {
  switch (bits3) {
    case "100":
      return "F";
    case "010":
      return "A";
    case "000":
      return "N";
    default:
      throw new Error(`FAB 코드가 유효하지 않습니다 (bits=${bits3}).`);
  }
}

// 메인 파싱 함수
function parseChipId(hexInputRaw) {
  const hex = normalizeHex(hexInputRaw);
  const originalBin = hexTo64BitBinary(hex);
  const reversedBin = reverseBits64(originalBin);

  // 비트 구간 (역순 기준)
  // LOTID: b[63:43] 21비트
  const lotBits = reversedBin.slice(0, 21);
  // Wafer: b[42:38] 5비트
  const waferBits = reversedBin.slice(21, 26);
  // X: b[37:30] 8비트
  const xBits = reversedBin.slice(26, 34);
  // Y: b[29:22] 8비트
  const yBits = reversedBin.slice(34, 42);
  // FAB: b[21:19] 3비트
  const fabBits = reversedBin.slice(42, 45);
  // Reserved: b[18:0] 19비트
  const reservedBits = reversedBin.slice(45, 64);

  const lotDec = parseInt(lotBits, 2);
  const waferDec = parseInt(waferBits, 2);
  const xDec = parseInt(xBits, 2);
  const yDec = parseInt(yBits, 2);
  const fabChar = mapFab(fabBits);

  const lotCode = lotIdToBase36Code(lotDec);
  const waferText = `W${waferDec.toString().padStart(2, "0")}`;

  const summary = `[${fabChar}]${lotCode}-${waferText}-${xDec}-${yDec}`;

  return {
    hex,
    originalBin,
    reversedBin,
    fields: {
      LOTID: { bits: lotBits, dec: lotDec, display: lotCode, range: "63:43" },
      Wafer: { bits: waferBits, dec: waferDec, display: waferText, range: "42:38" },
      X: { bits: xBits, dec: xDec, display: String(xDec), range: "37:30" },
      Y: { bits: yBits, dec: yDec, display: String(yDec), range: "29:22" },
      FAB: { bits: fabBits, dec: parseInt(fabBits, 2), display: fabChar, range: "21:19" },
      Reserved: {
        bits: reservedBits,
        dec: parseInt(reservedBits, 2),
        display: "(unused)",
        range: "18:0"
      }
    },
    summary
  };
}

// DOM 연결
function $(id) {
  return document.getElementById(id);
}

function clearResult() {
  $("summary").textContent = "";
  $("originalBits").textContent = "";
  $("reversedBits").textContent = "";
  $("resultBody").innerHTML = "";
}

function showError(msg) {
  const box = $("errorBox");
  box.style.display = "block";
  box.textContent = msg;
}

function hideError() {
  const box = $("errorBox");
  box.style.display = "none";
  box.textContent = "";
}

function renderResult(result) {
  $("summary").textContent = result.summary;
  $("originalBits").textContent = groupBits(result.originalBin, 4);
  $("reversedBits").textContent = groupBits(result.reversedBin, 4);

  const tbody = $("resultBody");
  tbody.innerHTML = "";

  const order = ["LOTID", "Wafer", "X", "Y", "FAB", "Reserved"];

  for (const key of order) {
    const f = result.fields[key];
    const tr = document.createElement("tr");

    const tdField = document.createElement("td");
    tdField.textContent = key;

    const tdRange = document.createElement("td");
    tdRange.textContent = f.range;

    const tdBits = document.createElement("td");
    const codeBits = document.createElement("code");
    codeBits.textContent = f.bits;
    tdBits.appendChild(codeBits);

    const tdDec = document.createElement("td");
    tdDec.textContent = isNaN(f.dec) ? "" : String(f.dec);

    const tdDisp = document.createElement("td");
    tdDisp.textContent = f.display;

    tr.appendChild(tdField);
    tr.appendChild(tdRange);
    tr.appendChild(tdBits);
    tr.appendChild(tdDec);
    tr.appendChild(tdDisp);

    tbody.appendChild(tr);
  }
}

function onParseClick() {
  hideError();
  clearResult();
  const input = $("hexInput").value;

  try {
    const result = parseChipId(input);
    renderResult(result);
  } catch (e) {
    showError(e.message || String(e));
  }
}

function onClearClick() {
  $("hexInput").value = "";
  hideError();
  clearResult();
}

window.addEventListener("DOMContentLoaded", () => {
  $("parseBtn").addEventListener("click", onParseClick);
  $("clearBtn").addEventListener("click", onClearClick);

  $("hexInput").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      onParseClick();
    }
  });
});

