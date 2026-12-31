const voucher = (color, name, amount) =>
  '<g transform="translate(88 34) rotate(-8 83 50)"><rect x="-8" y="4" width="165" height="98" rx="12" fill="white" transform="rotate(17 80 50)"/><rect width="165" height="98" rx="12" fill="' +
  color +
  '"/><path d="M88 98Q100 25 165 29V87Q165 98 154 98Z" fill="white" opacity=".12"/><path d="M130 5V93" stroke="#fff" opacity=".48" stroke-width="2" stroke-dasharray="4 4"/><g fill="white" font-family="Arial,sans-serif" font-weight="800"><text x="16" y="36" font-size="18">' +
  name +
  '</text><text x="16" y="77" font-size="20">' +
  amount +
  "</text></g></g>";
const laptop =
  '<g transform="translate(175 79) skewY(5)"><path d="M-65 -57H87Q95 -57 94 -49L82 37H-78L-67 -54Z" fill="#202336" stroke="#707185" stroke-width="2"/><path d="M-60 -51H88L77 30H-71Z" fill="#262077"/><path d="M-71 29Q30 -95 81 8L78 30Z" fill="#7145ff"/><path d="M-61 -5Q7 60 88 -49L77 30H-70Z" fill="#17c4ec"/><path d="M-71 30L84 -29L77 30Z" fill="#3822a5"/><path d="M-78 37H82L50 61H-112Z" fill="#9c9daf"/><path d="M-74 39H70L52 51H-89Z" fill="#28293e"/><path d="M-112 61H50L82 37V42L51 66H-107Z" fill="#484861"/></g>';
const gpu =
  '<g transform="translate(75 44) rotate(-6 95 40)"><rect width="190" height="84" rx="11" fill="#1f2338" stroke="#62688a" stroke-width="2"/><rect x="8" y="8" width="174" height="68" rx="8" fill="#2b304d"/><path d="M10 10L60 74H35L8 38Z" fill="#7852ff" opacity=".45"/><circle cx="56" cy="42" r="27" fill="#181b2c" stroke="#8565ff" stroke-width="2.5"/><circle cx="134" cy="42" r="27" fill="#181b2c" stroke="#18c9f2" stroke-width="2.5"/><circle cx="56" cy="42" r="9" fill="#7852ff"/><circle cx="134" cy="42" r="9" fill="#18c9f2"/><rect x="74" y="4" width="42" height="11" rx="3" fill="#7852ff"/><text x="95" y="13" text-anchor="middle" fill="white" font-family="Arial,sans-serif" font-weight="800" font-size="9">RTX GPU</text></g>';
const chair =
  '<g transform="translate(170 84)"><path d="M-24 -64Q0 -72 24 -64L32 -6Q34 14 22 24H-22Q-34 14 -32 -6Z" fill="#28293f" stroke="#6e56f8" stroke-width="2.5"/><path d="M-14 -54H14L19 10H-19Z" fill="#5e43e8"/><rect x="-12" y="-48" width="24" height="10" rx="5" fill="#1e2034"/><rect x="-34" y="20" width="68" height="14" rx="7" fill="#202236"/><path d="M-38 2V22M38 2V22" stroke="#474a66" stroke-width="5" stroke-linecap="round"/><path d="M0 34V50M-28 56L0 48L28 56" stroke="#474a66" stroke-width="5" stroke-linecap="round"/></g>';
const mouse =
  '<g transform="translate(164 80) rotate(28)"><rect x="-37" y="-58" width="78" height="120" rx="39" fill="#252737"/><rect x="-41" y="-63" width="78" height="120" rx="39" fill="#464965"/><path d="M-40 -9H36M-2 -63V-9" stroke="#151424" stroke-width="3"/><rect x="-7" y="-44" width="10" height="23" rx="4" fill="#bdff57"/><path d="M-12 32L0 41L11 24" fill="none" stroke="#bdff57" stroke-width="5"/></g>';
const phones =
  '<g transform="translate(170 83) rotate(-16)"><path d="M-57 12V-8a57 57 0 1 1 114 0V15" fill="none" stroke="#29263d" stroke-width="15"/><path d="M-57 10V-8a57 57 0 1 1 114 0V15" fill="none" stroke="#646382" stroke-width="6"/>' +
  [-1, 1]
    .map(
      (i) =>
        '<g transform="scale(' +
        i +
        ' 1) rotate(14 50 26)"><rect x="38" y="-6" width="34" height="66" rx="17" fill="#26253b"/><rect x="33" y="-5" width="25" height="65" rx="12" fill="#484961"/><rect x="37" y="2" width="14" height="50" rx="8" fill="#666884"/></g>',
    )
    .join("") +
  "</g>";
const keyboard =
  '<g transform="translate(72 52) rotate(-10 98 30)"><rect width="196" height="72" fill="#3b345a" rx="7"/>' +
  Array.from(
    { length: 52 },
    (_, i) =>
      '<rect x="' +
      (8 + (i % 13) * 14) +
      '" y="' +
      (6 + Math.floor(i / 13) * 15) +
      '" width="12" height="12" rx="2" fill="' +
      (i % 7 === 0 ? "#ffab73" : i % 5 === 1 ? "#b1a2ff" : "#eeeaff") +
      '"/>',
  ).join("") +
  "</g>";

export function picture(x) {
  const s = (x.prize || "") + " " + x.title,
    amt = x.value ? x.value.toLocaleString() + "원" : "GIFT CARD";
  let [bg, shape] =
    x.kind === "AI 구독권"
      ? ["#eae3ff", voucher("#6443bc", "AI PASS", "PREMIUM")]
      : /그래픽\s*카드|\brtx\b|\bgtx\b|라데온|\bgpu\b/i.test(s)
        ? ["#e2e6ff", gpu]
        : /의자|chair|시크릿랩|에르고휴먼|데스크/i.test(s)
          ? ["#ebe5ff", chair]
          : /마우스|mouse/i.test(s)
            ? ["#e1f5e1", mouse]
            : /키보드|keyboard/i.test(s)
              ? ["#ffeadb", keyboard]
              : /헤드[셋폰]|headset|이어폰|에어팟|버즈/i.test(s)
                ? ["#ffebe0", phones]
                : /노트북|맥북|모니터|조립\s*pc|미니\s*pc|laptop|gaming pc|monitor/i.test(
                      s,
                    ) || x.kind === "PC·그래픽카드"
                  ? ["#e3e7ff", laptop]
                  : /네이버|N\s*페이/.test(s)
                    ? ["#dff7ed", voucher("#04b767", "N pay", amt)]
                    : /배달의\s*민족|배민/.test(s)
                      ? ["#d9f6f7", voucher("#07b5b0", "배달의민족", amt)]
                      : /스타벅스|스벅|커피|투썸|메가\s*커피/.test(s)
                        ? ["#e0f3ea", voucher("#00704a", "COFFEE", amt)]
                        : /올리브영/.test(s)
                          ? ["#eff4ce", voucher("#687e00", "OLIVE YOUNG", amt)]
                          : x.kind === "뷰티·패션·식품"
                            ? [
                                "#ffe8f0",
                                voucher("#db4b82", "BEAUTY & LIFE", "GIFT BOX"),
                              ]
                            : x.kind === "모바일·가전" ||
                                x.kind === "게이밍기어·의자"
                              ? [
                                  "#e4e9fb",
                                  voucher("#343962", "TECH GEAR", "GIVEAWAY"),
                                ]
                              : ["#fce5ed", voucher("#d74c7f", "GIFT", amt)];
  return (
    '<div class="picture" style="background:' +
    bg +
    '"><svg viewBox="0 0 340 164" aria-hidden="true"><ellipse cx="170" cy="143" rx="85" ry="7" fill="#332247" opacity=".09"/>' +
    shape +
    "</svg></div>"
  );
}
