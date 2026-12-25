// 위키미디어 공용의 자유 이용 사진. 화면에 작가와 라이선스를 적고 원본으로 연결한다.
// CC BY-NC처럼 조건이 더 붙은 사진은 쓰지 않는다.
export type Photo = { place: string; artist: string; license: string; file: string; src: string };

const photo = (path: string, place: string, artist: string, license: string, width = 960): Photo => {
  const file = path.split("/").pop()!;
  return { place, artist, license, file, src: `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/${width}px-${file}` };
};
export const page = (p: Photo) => `https://commons.wikimedia.org/wiki/File:${p.file}`;

const HERO: Photo[] = [
  photo("f/f8/Seongsan,_Jeju_Island.jpg", "성산 마을", "Bernard Gagnon", "CC0", 1920),
  photo("0/0e/Hamdeok_Beach.jpg", "함덕 해변", "Hong Da Hyeon", "CC0", 1920),
  photo("c/ca/Sanbangsan_Mountain_01.jpg", "산방산과 마을", "Bernard Gagnon", "CC0", 1920),
];

/** 첫 화면 사진은 접속할 때마다 하나를 고른다. 서버에서 골라 넘기므로 브라우저와 어긋나지 않는다. */
export const heroPhoto = () => HERO[Math.floor(Math.random() * HERO.length)];

export const REGION_PHOTO: Record<string, Photo> = {
  jeju_new: photo("9/94/Yeon-dong_Jeju_City_Korea.jpg", "연동 일대", "제주특별자치도청", "공공누리 1유형"),
  jeju_old: photo("3/31/Gwandeokjeong_Pavilion_and_Jeju_Mok_Office_2.JPG", "관덕정·제주목 관아", "Thddbwnd", "CC BY-SA 3.0"),
  aewol: photo("d/d4/Gwakji_Beach_in_Jeju_Island%2C_2022.jpg", "곽지해수욕장", "Jeong seolah", "CC0"),
  hallim: photo("2/2e/Hyeopjae_Beach_Scenery.jpg", "협재해수욕장과 비양도", "Lcarrion88", "CC BY-SA 4.0"),
  hangyeong: photo("d/d3/View_from_Suwolbong.jpg", "수월봉에서 본 차귀도", "Sohyeon Bak", "CC BY-SA 3.0"),
  jocheon: photo("0/0e/Hamdeok_Beach.jpg", "함덕해수욕장", "Hong Da Hyeon", "CC0"),
  gujwa: photo("9/98/Jeju_woljeongri_beach_2.jpg", "월정리 해변", "Sgroey", "CC BY-SA 4.0"),
  seongsan: photo("6/61/Seongsan_Ilchulbong_from_the_air.jpg", "성산일출봉", "Korea.net", "CC BY-SA 2.0"),
  pyoseon: photo("6/62/%ED%91%9C%EC%84%A0%ED%95%B4%EB%B9%84%EC%B9%98%ED%95%B4%EB%B3%80_%282%29.jpg", "표선해비치해변", "Jocelyndurrey", "CC BY-SA 4.0"),
  namwon: photo("a/a9/%EC%82%B0163_Wimi-ri%2C_Namwon-eup%2C_Seogwipo%2C_Jeju-do%2C_South_Korea_-_panoramio.jpg", "위미리 해안", "Maksim Safiullin", "CC BY 3.0"),
  seogwipo_dong: photo("c/ca/Jeongbang_Falls.jpg", "정방폭포", "Badara25.ba", "CC BY-SA 3.0"),
  jungmun: photo("5/56/Daepo_Jusangjeolli_Cliff_01.jpg", "대포 주상절리", "Bernard Gagnon", "CC0"),
  andeok: photo("c/ca/Sanbangsan_Mountain_01.jpg", "산방산", "Bernard Gagnon", "CC0"),
  daejeong: photo("f/fe/Songaksan.jpg", "송악산", "Lcarrion88", "CC BY-SA 4.0"),
};
