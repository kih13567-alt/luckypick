export const today = (time = Date.now()) =>
  new Date(time + 32400000).toISOString().slice(0, 10);
export function validDate(d) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d
  );
}
export const active = (x, now = Date.now()) =>
  validDate(x.end) &&
  (!x.start || (validDate(x.start) && x.start <= today(now))) &&
  x.end >= today(now) &&
  (!x.stop || x.stop > now);
export function secure(link) {
  try {
    let url = new URL(link);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {}
  return "";
}
export function costs(body) {
  const patterns = [
    [
      "배송비",
      /배송료|배송비|착불|shipping (?:fees?|costs?|charges?)|pay for shipping/i,
    ],
    ["관세", /관세|통관료|customs (?:duty|duties|fees)|import (?:tax|duties)/i],
    ["제세공과금", /제세\s*공과금|제세금|tax(?:es)?\b|원천징수/i],
  ];
  return patterns.flatMap(([name, re]) => {
    let texts = body.split(/[!。\n]|\. /).filter((s) => re.test(s));
    if (!texts.length) return [];
    if (
      texts.every(
        (s) =>
          /(배송비|배송료|관세|제세\s*공과금)\s*(?:는|은|가|이)?\s*(?:없|무료|면제|0원|주최[측사]\s*부담)|무료\s*배송|no shipping fees|free shipping/i.test(
            s,
          ) && !/(착불|당첨자|본인|별도|winner|추가)/i.test(s),
      )
    )
      return [];
    return [name];
  });
}
export const CATEGORIES = [
  "전체",
  "PC·그래픽카드",
  "게이밍기어·의자",
  "모바일·가전",
  "상품권·기프티콘",
  "뷰티·패션·식품",
  "AI 구독권",
  "생활·기타",
];
export const TECH_KINDS = ["PC·그래픽카드", "게이밍기어·의자", "모바일·가전"];
const pcGpuRE =
  /그래픽\s*카드|지포스|geforce|라데온|radeon|\brtx\s*\d|\bgtx\s*\d|\brx\s*\d{3,4}|조립\s*pc|게이밍\s*pc|미니\s*pc|데스크[탑톱]|컴퓨터\s*본체|노트북|맥북|macbook|그램\b|갤럭시\s*북|모니터|monitor|laptop|gaming\s*pc|mini\s*pc|graphics\s*card|\bgpu\b|\bcpu\b|라이젠|ryzen|코어\s*울트라|메인보드|motherboard|\bssd\b|nvme|외장\s*하드|\bram\b|파워\s*서플라이|수랭\s*쿨러|\bpc\b/i;
const gearChairRE =
  /게이밍\s*의자|사무용\s*의자|메쉬\s*의자|컴퓨터\s*의자|시크릿랩|secretlab|에르고휴먼|시디즈|루나랩|데스크\s*셋업|모션\s*데스크|게이밍\s*책상|의자(?!\s*에)|gaming\s*chair|ergonomic\s*chair|키보드|keyboard|마우스|mouse|장패드|마우스\s*패드|헤드셋|headset|게이밍\s*이어폰|마이크\b|microphone|컨트롤러|controller|게임\s*패드|조이스틱|레이싱\s*휠|스크린\s*바|screenbar|스트림\s*덱|캡처\s*보드|웹캠|webcam|gaming\s*gear|hyperx|razer|로지텍|logitech/i;
const mobileApplianceRE =
  /아이폰|iphone|아이패드|ipad|애플\s*워치|apple\s*watch|에어팟|airpods|갤럭시|galaxy|버즈\b|스마트\s*폰|smartphone|스마트\s*워치|태블릿|tablet|이어폰|earbuds|earphones|헤드폰|headphones|스피커|speaker|사운드\s*바|카메라|camera|빔\s*프로젝터|닌텐도|nintendo|스위치|switch\s*2?|플레이스테이션|playstation|\bps5\b|\bxbox\b|스팀\s*덱|steam\s*deck|vr\s*glasses|메타\s*퀘스트|공기\s*청정기|청소기|로봇\s*청소기|가습기|제습기|에어\s*프라이어|커피\s*머신|전자\s*레인지|드라이기|다이슨|dyson|손난로|보조\s*배터리|충전기|킨들|kindle|redmi/i;
const beautyFoodRE =
  /올리브영(?!\s*(?:기프트|상품권|금액권))|화장품|스킨\s*케어|앰플|세럼|토너|크림|마스크\s*팩|선크림|쿠션|립스틱|틴트|향수|퍼퓸|핸드\s*크림|바디\s*워시|샴푸|뷰티|이너\s*뷰티|콜라겐|비타민|영양제|홍삼|유산균|다이어트|티셔츠|후드|맨투맨|패딩|자켓|모자|운동화|스니커즈|나이키|아디다스|가방|백팩|지갑|패션|치킨(?!\s*(?:쿠폰|기프티콘|교환권))|피자|한우|삼겹살|과일|간식|디저트|과자|초콜릿|케이크|음료|밀키트|라면|식품|먹거리/i;
const cashRE =
  /상품권|기프티|기프트|기프콘|금액권|교환권|커피|네이버\s*페이|N\s*페이|카카오\s*페이|페이\s*포인트|모바일\s*쿠폰|아메리카노|스타벅스|스벅|투썸|메가\s*커피|컴포즈|배달의\s*민족|배민|요기요|쿠팡\s*이츠|치킨\s*(?:쿠폰|기프티콘|교환권)|배스킨\s*라빈스|현금|원\s*권|gift\s*card|e-?gift|cash\b|paypal|voucher/i;
const anyTechRE = new RegExp(
  [pcGpuRE.source, gearChairRE.source, mobileApplianceRE.source].join("|"),
  "i",
);
export function classifyKind({ prize = "", title = "", body = "", duration = "" }) {
  const ref = prize || title;
  const cleanInfo = (title + "\n" + body).replace(/https?:\/\/\S+/g, "");
  const pick = (s) =>
    gearChairRE.test(s)
      ? "게이밍기어·의자"
      : pcGpuRE.test(s)
        ? "PC·그래픽카드"
        : mobileApplianceRE.test(s)
          ? "모바일·가전"
          : beautyFoodRE.test(s)
            ? "뷰티·패션·식품"
            : "";
  return duration
    ? "AI 구독권"
    : prize && cashRE.test(prize) && !anyTechRE.test(prize)
      ? "상품권·기프티콘"
      : pick(ref) ||
        (cashRE.test(ref) ? "상품권·기프티콘" : "") ||
        pick(title) ||
        (cashRE.test(cleanInfo) && !anyTechRE.test(title)
          ? "상품권·기프티콘"
          : "") ||
        pick(cleanInfo) ||
        (cashRE.test(cleanInfo) ? "상품권·기프티콘" : "생활·기타");
}
export function normalizeKind(x) {
  if (CATEGORIES.includes(x.kind) && x.kind !== "전체") return x.kind;
  return classifyKind(x);
}
export function analyze(x, now = Date.now()) {
  let { title, body, source, url, world } = x;
  let info = title + "\n" + body;
  if (
    !active(x, now) ||
    !secure(url) ||
    !body ||
    /이벤트\s*(?:조기\s*)?종료(?:되었|됐|입니다)|접수\s*마감되|giveaway (?:is closed|has ended)/i.test(
      info,
    )
  )
    return null;
  if (
    /(?:open to|limited to|for) (?:legal )?(?:us|uk|u\.s\.|u\.k\.|canadian|australian|german) residents|residents.{0,40}in the (?:u\.s\.|united states)|(?:구매|결제|주문)\s*(?:인증|필수|고객|후|시|영수증|하신|자만)|유료\s*(?:구독|가입|회원)\s*(?:필수|시|인증|한정|해야|후|대상)|유료 회원$|배송\s*불가.{0,20}제주|기존 고객|매장에서.{0,24}지급|매장\s*방문|방문\s*(?:인증|필수|수령)|현장\s*(?:수령|방문|참여)|직접\s*수령|배송\s*대행|(?:제주|도서\s*산간).{0,22}(?:불가|제외|불가능)|(?:except|exclud\w*).{0,55}south korea|\b(?:contiguous us|us|usa|uk|canada|australia|europe|germany|france|united states|united kingdom|EU) only|(?:only open to|only available (?:in|to)|restricted to|open only to|residents of (?:the )?)(?![^.\n]{0,100}(?:worldwide|global|korea)).{0,30}(?:united states|uk\b|usa?\b|canada|australia|europe|germany|france|united kingdom)|(?:제주|한국|대한민국).{0,8}(?:배송 제외|배송 불가|참여 불가)|ships? only (?:in|to) (?!korea|south korea)|nur (?:in|für) deutschland|(?:purchase|payment) (?:is )?required|buy to enter|선입금|보증금 입금/i.test(
      info.replace(/no (?:purchase|payment) (?:is )?required/gi, ""),
    )
  )
    return null;
  if (/^https?:/i.test(x.prize)) {
    x.form = secure(x.prize);
    x.prize = "";
  }
  if (!x.prize && !world) {
    const direct =
      body.match(
        /(?:이벤트\s*)?(?:경품|혜택\s*내역|선물\s*구성|증정\s*경품)(?=[:：\s])\s*[:：\-]\s*[-• ]?([^\n]{3,68})(?:\n|$)/,
      )?.[1] ||
      body.match(
        /(?:^|\n)\s*(?:[🎁📌🎉✨•\-*[\]<>【】]\s*)*(?:이벤트\s*)?(?:경품|혜택\s*내역)\s*[:：]?\s*\n+\s*(?:[•\-*🥇1️⃣①]\s*(?:1등\s*[|:：]\s*)?)?([^\n]{3,68})(?:\n|$)/u,
      )?.[1];
    if (direct && !/^https?:/i.test(direct.trim())) x.prize = direct.trim();
  }
  if (!x.announce && !world) {
    const m = body.match(
      /당첨자\s*발표\s*[:：]?\s*(?:\n\s*)?(?:(20\d\d)[년.\/-]\s*)?(\d{1,2})[월.\/-]\s*(\d{1,2})/,
    );
    if (m) {
      let day = m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
      let d =
        (m[1] || +x.end.slice(0, 4) + (day < x.end.slice(5) ? 1 : 0)) +
        "-" +
        day;
      if (
        validDate(d) &&
        d >= x.end &&
        Date.parse(d) - Date.parse(x.end) < 100 * 86400000
      )
        x.announce = d;
    }
  }
  const ref = x.prize || title;
  const cleanInfo = info.replace(/https?:\/\/\S+/g, "");
  const duration =
    aiPass([ref, title].join(" ")) ||
    aiPass(body.split(/GIVEAWAY PRIZE/i).at(-1));
  const kind = classifyKind({ prize: x.prize, title, body, duration });
  if (
    kind === "생활·기타" &&
    !/경품|추첨|당첨|증정|지급|나눔|선물|드림|드립니다|보내\s*드|쏩니다|giveaway|prize/i.test(
      info,
    )
  )
    return null;
  if (
    /(?:체험단|스터디|서포터즈|기자단).{0,18}모집|장학생|무료 체험|[0-9]주 무료|청년 모집|체험단 신청|신입 모집/.test(
      title,
    )
  )
    return null;
  const uses = [
    ["구독", /구독|subscribe to (?!giveawaybase)/i],
    ["팔로우", /팔로[우잉]|follow (?:us|@|on)/i],
    ["HYPE", /\bHYPE\b|하이프(?:\s*버튼)?/i],
    ["좋아요", /좋아요|like (?:our|the post)/i],
    ["댓글", /댓글|comment/i],
    ["설문", /설문|만족도 조사|survey/i],
    ["퀴즈", /퀴즈|정답|quiz/i],
    [
      "가입·로그인",
      /대상.{0,15}회원|회원\s*(?:가입|아이디|ID)|로그인|앱\s*(?:다운|설치)|log in|sign up|create (?:a |an )?(?:free )?account/i,
    ],
    ["친구 태그", /친구.{0,12}(?:태그|소환|언급)|tag (?:a |your )?friend/i],
    [
      "공유",
      /리그램|리포스트|공유(?:하기|해|하| 인증|하기|하고)|게시물 공유|retweet|share (?:this|the post)/i,
    ],
    [
      "인증·제작",
      /인증샷|캡[처쳐]|사연 작성|후기(?:를)? 작성|손글씨|사진 촬영|사진.{0,10}업로드|영상 제작|인증 이벤트|upload a/i,
    ],
  ];
  const actions = uses.filter(([, r]) => r.test(info)).map(([a]) => a);
  const level = actions.some((a) =>
    ["친구 태그", "공유", "인증·제작"].includes(a),
  )
    ? "어려움"
    : actions.includes("가입·로그인") || !actions.length
      ? "중간"
      : "쉬움";
  const digital =
    !!duration ||
    ((!world ||
      /기프티|digital (?:code|gift card)|e-gift card|paypal/i.test(info)) &&
      !anyTechRE.test(cleanInfo) &&
      kind === "상품권·기프티콘" &&
      /기프티|기프콘|네이버\s*페이|모바일|N\s*페이|카카오\s*페이|기프트콘|문자 발송|카카오톡으로 발송|digital (?:code|gift card)|e-gift card|paypal/i.test(
        info,
      ));
  const jeju =
    /제주(?:도)?\s*(?:포함|배송 가능)|전국\s*(?:무료\s*)?배송|ships? to jeju/i.test(
      info,
    );
  const needs = [];
  if (duration) needs.push("한국 계정 사용 가능 여부");
  if (!digital && !jeju) needs.push(world ? "한국·제주 배송" : "제주 배송");
  if (world) needs.push("한국 거주 자격");
  if (
    !actions.length ||
    !/(무료|free entr|no purchase|댓글|퀴즈|설문|팔로우|구독|좋아요)/i.test(
      info,
    ) ||
    /구매|결제|유료|이용자 대상|고객 감사|보험료|가입 고객/.test(info)
  )
    needs.push("무료 참여 조건");
  const fees = costs(body);
  const value = wonAmount(x.prize || title);
  const channel = /youtu\.be|youtube\.com|유튜브/i.test(url + info)
    ? "YouTube"
    : /instagram|인스타/i.test(url + info)
      ? "Instagram"
      : /naver|네이버 블로그/i.test(url)
        ? "네이버"
        : /gleam/i.test(info + url)
          ? "Gleam"
          : source;
  const exact = body.match(
    /(?:마감|까지|~|종료|접수기간|참여 기간)[^\n]{0,32}?(\d{1,2}):(\d\d)\s*(?:까지|마감|종료|$)/m,
  );
  let stop = x.stop;
  if (!world && exact && +exact[1] < 24)
    stop = Date.parse(
      x.end + "T" + exact[1].padStart(2, "0") + ":" + exact[2] + ":00+09:00",
    );
  if (stop && stop <= now) return null;
  return {
    ...x,
    body: body.slice(0, 2200),
    stop,
    channel,
    kind,
    duration,
    actions,
    fees,
    level,
    value,
    needs,
    digital,
    jeju,
    checked: now,
  };
}

export function wonAmount(s) {
  if (
    /총\s*[\d약]|상금 규모|배송비|관세|제세|구매금액|최대|할인|최소|이상|미만|추첨금/.test(
      s,
    )
  )
    return 0;
  const found = [
    ...s.matchAll(/([\d,]+(?:\.\d+)?)\s*(만|천|백)?\s*원(?:권)?/g),
  ];
  if (found.length !== 1) return 0;
  const [, a, u] = found[0],
    num =
      Number(a.replaceAll(",", "")) *
      ({ 만: 10000, 천: 1000, 백: 100 }[u] || 1);
  return Number.isSafeInteger(num) && num > 0 ? num : 0;
}

export function shipping(x) {
  const s = (x.prize || "") + "\n" + x.body;
  if (
    x.digital ||
    /배송지\s*(?:불필요|필요 없)|이메일로\s*(?:전송|발송)|e-?gift card|digital (?:code|gift card|delivery)|steam (?:game )?key|via paypal/i.test(
      s,
    )
  )
    return "배송지 불필요";
  if (x.jeju) return "제주 배송 가능";
  if (
    /국내\s*배송|배송\s*지역|배송지|한국으로 배송|ships? (?:only )?to|worldwide shipping|shipping (?:worldwide|within)/i.test(
      s,
    )
  )
    return "배송 조건 확인";
  return "배송 지역 미기재";
}
export function videoID(url) {
  if (!secure(url)) return "";
  const u = new URL(url),
    host = u.hostname.replace(/^(www|m)\./, "");
  const id =
    host === "youtu.be"
      ? u.pathname.slice(1)
      : host === "youtube.com"
        ? u.pathname === "/watch"
          ? u.searchParams.get("v")
          : u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]
        : "";
  return /^[\w-]{11}$/.test(id || "") ? id : "";
}
export function aiPass(text) {
  const brand =
    /(?:chat\s*gpt|챗GPT|챗지피티|클로드|claude|gemini|제미나이|제미니|perplexity|퍼플렉시티|copilot|코파일럿|grok|미드저니|midjourney|cursor|커서 AI|google AI|구글 AI|notion AI|suno|runway|imagen limitless|인공지능|AI\s*(?:구독권|이용권|서비스|플랜|도구|subscription|membership|license|pro\b))/i;
  const plan =
    /(?:구독권|이용권|사용권|멤버십|라이선스|개월권|월간|연간|개월|[0-9]+년권|subscription|license|membership|months?\b|years?\b|lifetime|premium plan|\b(?:Plus|Ultra|Pro|Max)\b|플러스|프로 이용)/i;
  const t = text.replace(/\s+/g, " ");
  for (const m of t.matchAll(new RegExp(brand.source, "ig"))) {
    const context = t.slice(
      Math.max(0, m.index - 52),
      m.index + m[0].length + 52,
    );
    if (
      !plan.test(context) ||
      /(?:free trial|무료 체험|단순 체험)/i.test(context)
    )
      continue;
    const duration =
      context.match(
        /(?:\d+|one|two|three|six|twelve|a)\s*(?:개월|년권?|months?\b|years?\b)|lifetime|평생|연간/i,
      )?.[0] || (/x year of/i.test(context) ? "1년" : "");
    return duration.replace(/^(a|one) year$/i, "1년") || "기간 확인 바람";
  }
  return "";
}
