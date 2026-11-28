/* ============================================================
 * 갠날이 오피스 — 실시간 DB 설정
 * ------------------------------------------------------------
 * Supabase 무료 프로젝트를 만든 뒤 아래 두 값을 채우면
 * 페이지를 여는 모든 피클이 같은 방을 실시간으로 함께 씁니다.
 *
 *   supabaseUrl     : https://arrvlzpqekgyaqucbjac.supabase.co
 *   supabaseAnonKey : sb_publishable_... (publishable / anon key)
 *
 * 기본값은 이미 채워져 있습니다. 다른 프로젝트로 바꾸고 싶으면
 * 페이지의 ⚙️ 설정 > 실시간 DB 연결 에서 덮어쓸 수 있습니다.
 * (설정값은 그 브라우저에 저장되어 config.js 기본값보다 우선합니다)
 *
 * ⚠️ 이 파일은 PUBLIC 저장소에 그대로 올라갑니다.
 *    비밀번호·PIN·개인정보를 절대 적지 마세요.
 *    방 비밀번호는 저장소가 아니라 Supabase office_rooms 테이블의
 *    pin_hash (SHA-256) 로만 보관됩니다. (아래 rooms 의 locked 는
 *    "기본으로 잠글지" 여부만 정합니다)
 * ============================================================ */
window.PICKLE_HQ_CONFIG = {
  supabaseUrl: "https://arrvlzpqekgyaqucbjac.supabase.co",
  supabaseAnonKey: "sb_publishable_L5fVEUvMdP_uxqc5bwiPFg_U_ykLCyE",
  roomCode: "gannali-office",
  roomName: "갠날이 오피스",
  subtitle: "합동 운영 · 실시간 동기화",

  /* 방 3개 — 앞의 방이 기본(공개) 방입니다.
   * locked: true  → 비밀번호 게이트를 먼저 띄웁니다 (비밀번호 값은 여기에 없음) */
  rooms: [
    {
      code: "gannali-office",
      name: "갠날이 오피스",
      label: "공개 체험용",
      icon: "🌐",
      subtitle: "합동 운영 · 실시간 동기화",
      locked: false,
      desc: "누구나 둘러보는 공개 오피스. 링크를 받은 사람이 체험하는 방이에요.",
    },
    {
      code: "gannali-family",
      name: "갠날이 오피스 · 가정",
      label: "가정용",
      icon: "🏠",
      subtitle: "가족 전용 · 비밀번호 잠금",
      locked: true,
      desc: "가족 대화와 가족 피클의 공간.",
    },
    {
      code: "gannali-work",
      name: "갠날이 오피스 · 업무",
      label: "업무용",
      icon: "💼",
      subtitle: "업무 전용 · 비밀번호 잠금",
      locked: true,
      desc: "실제 업무와 비즈니스 협업 공간.",
    },
  ],
};
