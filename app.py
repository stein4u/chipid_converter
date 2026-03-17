import streamlit as st


def normalize_hex(value: str) -> str:
    if not value:
        return ""
    s = value.strip()
    if s.startswith(("0x", "0X")):
        s = s[2:]
    s = "".join(s.split())
    return s.upper()


def hex_to_64bit_binary(hex_str: str) -> str:
    import re

    if not re.fullmatch(r"[0-9A-F]*", hex_str):
        raise ValueError("헥사 값에 0~9, A~F 이외의 문자가 포함되어 있습니다.")
    if len(hex_str) == 0:
        raise ValueError("헥사 값을 입력하세요.")
    if len(hex_str) > 16:
        raise ValueError("최대 16자리(64비트) 헥사까지만 허용됩니다.")

    padded = hex_str.rjust(16, "0")
    bin_str = "".join(f"{int(ch, 16):04b}" for ch in padded)
    return bin_str


def reverse_bits_64(bin64: str) -> str:
    if len(bin64) != 64:
        raise ValueError("내부 오류: 64비트 이진 문자열이 아닙니다.")
    return bin64[::-1]


def group_bits(bin_str: str, group_size: int = 4) -> str:
    return " ".join(bin_str[i : i + group_size] for i in range(0, len(bin_str), group_size))


def lotid_to_base36_code(lotid_decimal: int) -> str:
    # 10진 → 36진 문자열(0-9, a-z) → 대문자
    base36 = ""
    n = lotid_decimal
    if n == 0:
        base36 = "0"
    else:
        digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        while n > 0:
            n, rem = divmod(n, 36)
            base36 = digits[rem] + base36

    base36 = base36.upper()
    if len(base36) < 4:
        base36 = base36.rjust(4, "0")
    elif len(base36) > 4:
        # 상위 자릿수는 버리고 하위 4자만 사용
        base36 = base36[-4:]
    return base36


def map_fab(bits3: str) -> str:
    if bits3 == "100":
        return "F"
    if bits3 == "010":
        return "A"
    if bits3 == "000":
        return "N"
    raise ValueError(f"FAB 코드가 유효하지 않습니다 (bits={bits3}).")


def parse_chip_id(raw_hex: str):
    hex_str = normalize_hex(raw_hex)
    original_bin = hex_to_64bit_binary(hex_str)
    reversed_bin = reverse_bits_64(original_bin)

    # 비트 구간 (역순 기준)
    lot_bits = reversed_bin[0:21]       # b[63:43]
    wafer_bits = reversed_bin[21:26]    # b[42:38]
    x_bits = reversed_bin[26:34]        # b[37:30]
    y_bits = reversed_bin[34:42]        # b[29:22]
    fab_bits = reversed_bin[42:45]      # b[21:19]
    reserved_bits = reversed_bin[45:64] # b[18:0]

    lot_dec = int(lot_bits, 2)
    wafer_dec = int(wafer_bits, 2)
    x_dec = int(x_bits, 2)
    y_dec = int(y_bits, 2)
    fab_char = map_fab(fab_bits)

    lot_code = lotid_to_base36_code(lot_dec)
    wafer_text = f"W{wafer_dec:02d}"

    summary = f"[{fab_char}]{lot_code}-{wafer_text}-{x_dec}-{y_dec}"

    fields = {
        "LOTID": {"bits": lot_bits, "dec": lot_dec, "display": lot_code, "range": "63:43"},
        "Wafer": {"bits": wafer_bits, "dec": wafer_dec, "display": wafer_text, "range": "42:38"},
        "X": {"bits": x_bits, "dec": x_dec, "display": str(x_dec), "range": "37:30"},
        "Y": {"bits": y_bits, "dec": y_dec, "display": str(y_dec), "range": "29:22"},
        "FAB": {"bits": fab_bits, "dec": int(fab_bits, 2), "display": fab_char, "range": "21:19"},
        "Reserved": {
            "bits": reserved_bits,
            "dec": int(reserved_bits, 2),
            "display": "(unused)",
            "range": "18:0",
        },
    }

    return {
        "hex": hex_str,
        "original_bin": original_bin,
        "reversed_bin": reversed_bin,
        "fields": fields,
        "summary": summary,
    }


def main():
    st.set_page_config(page_title="64bit Chip ID Parser", layout="wide")
    st.title("64bit Chip ID Parser (Streamlit)")

    st.markdown("64비트 헥사 칩 ID를 입력하면 비트 역순 변환 후 LOTID / Wafer / X / Y / FAB 필드를 파싱합니다.")

    col_input, col_info = st.columns([2, 1])

    with col_input:
        hex_input = st.text_input(
            "64비트 헥사 입력 (예: 0x00000EFACB)",
            value="",
            placeholder="0x0000000000000000 ~ 0xFFFFFFFFFFFFFFFF",
        )
        run = st.button("변환")

    error_msg = None
    result = None

    if run:
        try:
            result = parse_chip_id(hex_input)
        except Exception as e:
            error_msg = str(e)

    if error_msg:
        st.error(error_msg)

    if result:
        st.subheader("요약 결과")
        st.code(result["summary"], language="text")

        st.subheader("비트 정보")
        c1, c2 = st.columns(2)
        with c1:
            st.caption("원본 64비트")
            st.code(group_bits(result["original_bin"], 4), language="text")
        with c2:
            st.caption("역순 64비트")
            st.code(group_bits(result["reversed_bin"], 4), language="text")

        st.subheader("필드 상세")
        order = ["LOTID", "Wafer", "X", "Y", "FAB", "Reserved"]

        table_data = []
        for key in order:
            f = result["fields"][key]
            table_data.append(
                {
                    "필드": key,
                    "비트 범위 (역순 기준)": f["range"],
                    "Bit 값": f["bits"],
                    "10진": f["dec"],
                    "표기 문자열": f["display"],
                }
            )

        st.table(table_data)

    with col_info:
        st.markdown("### 규칙 요약")
        st.markdown(
            """
- 전체 64비트 **비트 역순** 후, MSB 기준 비트 분할  
  - LOTID: 21비트 (`b[63:43]`)  
  - Wafer: 5비트 (`b[42:38]`)  
  - X: 8비트 (`b[37:30]`)  
  - Y: 8비트 (`b[29:22]`)  
  - FAB: 3비트 (`b[21:19]`)  
  - Reserved: 19비트 (`b[18:0]`)  
- LOTID: 10진 → 36진수 → **4글자(0-9,A-Z)**  
- Wafer: 10진, `W` + 2자리 0패딩 (예: `W03`)  
- FAB(3비트):  
  - `100` → `F`  
  - `010` → `A`  
  - `000` → `N`  
  - 그 외값 → 에러
"""
        )


if __name__ == "__main__":
    main()

