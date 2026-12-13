class MeteorWordBank {
  private static readonly KO_SOURCE = [
    "사과 바나나 포도 딸기 수박 참외 복숭아 자두 오렌지 레몬 키위 망고 체리 앵두 살구 대추 감자 고구마 옥수수 당근 오이 호박 가지 양파 마늘 배추 무김치 상추 시금치 콩나물 버섯 토마토 파프리카 브로콜리 양배추 고추 생강 연근 우엉",
    "김밥 떡볶이 라면 비빔밥 불고기 냉면 만두 순대 어묵 김치찌개 된장국 미역국 떡국 잡채 갈비 삼겹살 치킨 피자 햄버거 샌드위치 스파게티 카레 볶음밥 주먹밥 도시락 국수 칼국수 수제비 호떡 붕어빵 팥빙수 아이스크림 초콜릿 사탕 과자 케이크 쿠키 식빵 우유 주스 요구르트 치즈 버터 계란 두부 햄 소시지",
    "학교 교실 칠판 책상 의자 연필 지우개 공책 필통 가방 교과서 사전 자 가위 풀 색연필 크레파스 물감 붓 도화지 시간표 급식 운동장 체육관 도서관 과학실 음악실 미술실 보건실 교무실 복도 계단 사물함 출석부 숙제 시험 성적표 방학 소풍 수학여행 졸업식 입학식 운동회 반장 짝꿍 선생님 친구 선배 후배",
    "국어 수학 영어 과학 사회 역사 도덕 음악 미술 체육 기술 가정 정보 한문 지리 물리 화학 생물 지구과학 경제 정치 문학 문법 독서 작문 덧셈 뺄셈 곱셈 나눗셈 분수 소수 도형 삼각형 사각형 원기둥 정육면체 방정식 함수 좌표 그래프 비례식 확률 통계 넓이 부피 각도",
    "가족 할아버지 할머니 아버지 어머니 오빠 언니 누나 동생 형제 자매 사촌 이모 삼촌 고모 외삼촌 조카 손자 손녀 부모님 아기 어린이 청소년 어른 이웃 주민 손님 주인 가수 배우 화가 작가 기자 의사 간호사 경찰관 소방관 요리사 농부 어부 군인 판사 변호사 과학자 발명가 운동선수 우주인 프로그래머 디자이너 사진가",
    "하늘 구름 바람 비 눈 번개 천둥 무지개 안개 이슬 서리 태풍 장마 햇빛 달빛 별빛 노을 새벽 아침 점심 저녁 한밤중 오늘 내일 어제 모레 주말 평일 봄 여름 가을 겨울 계절 날씨 기온 온도 습도 미세먼지 황사 폭염 한파 소나기 우박",
    "바다 강물 호수 시냇물 폭포 계곡 산봉우리 언덕 들판 사막 초원 숲속 정글 섬 반도 대륙 해변 모래 자갈 바위 동굴 화산 빙하 지진 해일 파도 갯벌 등대 항구 다리 터널 고속도로 골목 사거리 신호등 횡단보도 버스 지하철 기차 택시 자전거 비행기 헬리콥터 배 잠수함 트럭 구급차 소방차 오토바이 킥보드",
    "강아지 고양이 토끼 햄스터 거북이 금붕어 앵무새 병아리 닭 오리 거위 돼지 소 말 양 염소 당나귀 사자 호랑이 표범 치타 코끼리 기린 하마 코뿔소 얼룩말 원숭이 고릴라 판다 곰 늑대 여우 너구리 다람쥐 사슴 캥거루 코알라 펭귄 북극곰 물개 고래 상어 돌고래 문어 오징어 꽃게 새우 조개 불가사리 해파리",
    "나비 벌 개미 잠자리 메뚜기 귀뚜라미 매미 무당벌레 반딧불이 거미 달팽이 지렁이 개구리 올챙이 도마뱀 독수리 부엉이 참새 비둘기 까치 까마귀 제비 갈매기 백조 학 공작 타조 홍학 딱따구리 꾀꼬리",
    "장미 해바라기 튤립 국화 진달래 개나리 벚꽃 무궁화 백합 코스모스 민들레 나팔꽃 봉선화 채송화 수선화 연꽃 동백꽃 목련 철쭉 라벤더 소나무 대나무 은행나무 단풍나무 느티나무 버드나무 사과나무 선인장 잔디 이끼 나뭇잎 나뭇가지 열매 씨앗 새싹 꽃잎 뿌리 줄기",
    "컴퓨터 노트북 태블릿 스마트폰 키보드 마우스 모니터 프린터 스피커 이어폰 충전기 배터리 카메라 텔레비전 냉장고 세탁기 청소기 전자레인지 에어컨 선풍기 다리미 전기밥솥 시계 달력 거울 우산 수건 칫솔 치약 비누 샴푸 빗자루 걸레 쓰레기통 휴지 손전등 열쇠 지갑 안경 모자 장갑 목도리 양말 운동화 구두 슬리퍼 청바지 티셔츠 잠옷 교복 외투",
    "축구 야구 농구 배구 탁구 테니스 배드민턴 수영 달리기 줄넘기 태권도 유도 씨름 스케이트 스키 썰매 등산 낚시 볼링 골프 체조 피구 발야구 술래잡기 숨바꼭질 공기놀이 윷놀이 제기차기 연날리기 팽이치기 딱지치기 바둑 장기 체스 퍼즐 블록 인형 로봇 보드게임",
    "사랑 우정 행복 희망 용기 믿음 감사 배려 존중 정직 성실 책임 약속 노력 열정 인내 겸손 친절 평화 자유 정의 평등 나눔 봉사 협동 소통 공감 지혜 상상력 창의력 호기심 자신감 기쁨 슬픔 분노 걱정 설렘 그리움 외로움 즐거움 놀라움 부끄러움 뿌듯함",
    "나라 대한민국 서울 부산 대구 인천 광주 대전 울산 세종 제주도 독도 한강 백두산 한라산 지리산 설악산 경복궁 남산 성동구 마장동 한글 훈민정음 세종대왕 이순신 거북선 측우기 해시계 고려청자 태극기 애국가 무궁화 한복 김치 태권도 판소리 탈춤 아리랑 추석 설날 단오 정월대보름 한가위 송편 윷놀이",
    "지구 태양 달 별 행성 위성 은하수 우주 혜성 운석 유성 블랙홀 망원경 우주선 로켓 인공위성 화성 금성 목성 토성 수성 천왕성 해왕성 별자리 북극성 일식 월식 중력 대기권 궤도 산소 이산화탄소 수소 탄소 질소 원자 분자 세포 유전자 에너지 전기 자석 전류 전압 빛 소리 열 압력 마찰력",
    "인터넷 홈페이지 비밀번호 아이디 이메일 메시지 사진 동영상 파일 폴더 프로그램 코딩 알고리즘 데이터 정보 보안 개인정보 저작권 인공지능 로봇공학 가상현실 메타버스 드론 자율주행 반도체 센서 클라우드 검색 다운로드 업로드 저장 삭제 복사 붙여넣기 로그인 로그아웃 바이러스 백신",
    "아름답다 귀엽다 멋지다 재미있다 신나다 즐겁다 행복하다 따뜻하다 시원하다 차갑다 뜨겁다 맛있다 달콤하다 새콤하다 고소하다 부드럽다 단단하다 가볍다 무겁다 빠르다 느리다 높다 낮다 넓다 좁다 깊다 밝다 어둡다 조용하다 시끄럽다 깨끗하다 반짝이다 달리다 걷다 뛰다 날다 헤엄치다 노래하다 춤추다 웃다 읽다 쓰다 그리다 만들다 배우다 가르치다 생각하다 기억하다 도와주다 기다리다",
    "모험 여행 탐험 보물 지도 나침반 등불 성벽 왕관 기사 공주 왕자 마법사 요정 용 거인 해적 보물상자 비밀 열쇠고리 수수께끼 이야기 동화 소설 만화 영화 연극 음악회 전시회 박물관 미술관 놀이공원 동물원 수족관 캠핑 텐트 모닥불 별자리 축제 불꽃놀이 선물 생일 파티 풍선 촛불 편지 엽서 일기",
    "건강 운동 체력 근육 뼈 심장 폐 위장 두뇌 눈썹 이마 코끝 입술 손가락 발가락 무릎 어깨 허리 팔꿈치 발목 손목 머리카락 목소리 웃음 눈물 땀방울 감기 기침 열 두통 치과 병원 약국 반창고 체온계 마스크 손 씻기 양치질 잠 꿈 휴식"
  ];

  private static readonly EN_SOURCE = [
    "apple banana grape orange lemon peach pear plum cherry melon mango kiwi berry carrot potato tomato onion garlic pepper corn bean pea rice bread butter cheese milk egg meat fish chicken soup salad pizza noodle cookie candy cake juice water tea coffee sugar salt honey jam lunch dinner breakfast snack",
    "school class desk chair book pencil eraser ruler paper notebook marker crayon paint brush glue scissors bag lunchbox teacher student friend lesson homework test quiz grade score answer question idea story poem letter word sentence page chapter library gym playground hallway office board chalk",
    "family father mother brother sister baby uncle aunt cousin parent grandma grandpa child people person man woman boy girl neighbor guest doctor nurse farmer police driver pilot singer dancer artist writer actor chef baker painter scientist engineer player coach captain king queen prince princess",
    "sky cloud rain snow wind storm sun moon star light shadow rainbow thunder lightning fog ice frost spring summer autumn winter season weather morning noon evening night today tomorrow yesterday week month year hour minute second time clock calendar birthday holiday weekend",
    "sea ocean river lake pond stream island beach sand rock stone hill mountain valley forest jungle desert field garden park road street bridge tunnel city town village country world earth map north south east west left right up down inside outside near far",
    "dog cat rabbit mouse horse cow pig sheep goat duck goose hen chick bird eagle owl crow parrot penguin lion tiger bear wolf fox deer monkey zebra giraffe elephant camel kangaroo koala panda whale shark dolphin octopus crab frog snake turtle lizard bee ant butterfly spider snail worm",
    "flower rose tulip lily daisy tree leaf branch root seed grass bush forest plant fruit nut pine maple oak bamboo cactus moss petal stem",
    "house home room door window wall floor roof stair kitchen bedroom bathroom garden yard fence gate table sofa lamp bed pillow blanket mirror clock phone radio camera computer laptop tablet screen keyboard mouse printer speaker battery charger cable button switch",
    "shirt pants dress skirt coat jacket sweater hat cap scarf glove sock shoe boot sandal belt watch ring necklace glasses umbrella wallet key bottle cup glass plate bowl spoon fork knife pot pan box basket bucket towel soap brush comb toothbrush",
    "car bus train truck bike boat ship plane rocket subway taxi van tractor wagon helmet ticket station airport harbor road sign map engine wheel seat",
    "red blue green yellow orange purple pink brown black white gray gold silver color circle square triangle line dot shape size big small long short tall wide narrow high low heavy light hot cold warm cool new old young fast slow early late",
    "happy sad angry glad brave calm kind nice gentle polite honest proud shy funny silly smart clever wise quiet loud busy lazy tired hungry thirsty sleepy healthy sick strong weak rich poor easy hard simple clean dirty soft sharp sweet sour bitter fresh",
    "run walk jump swim fly climb dance sing play read write draw paint cook bake eat drink sleep wake sit stand open close push pull throw catch kick hit carry lift drop give take make build fix wash clean help learn teach study think know remember forget hope wish dream",
    "see look watch hear listen smell taste touch feel say tell speak talk ask answer call shout laugh smile cry shake nod wave clap point move turn stop start finish begin end win lose find hide keep share send bring buy sell pay save spend",
    "love friend peace hope joy fun luck gift party song music game sport team goal ball bat net race prize medal trophy hero dream wish magic secret treasure adventure journey travel trip visit camp tent fire smoke candle balloon card picture photo movie show concert festival",
    "one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred thousand first second third last half double number count add plus minus equal zero",
    "body head face hair eye ear nose mouth lip tooth tongue neck shoulder arm elbow hand finger knee leg foot toe heart brain blood bone skin voice health doctor medicine fever cough cold",
    "earth planet moon star comet galaxy space rocket orbit gravity energy power water fire air metal wood glass plastic paper stone gold iron copper atom cell science nature animal ocean volcano island",
    "internet email message video file folder program code robot data screen click online password network search browser website keyboard digital smart virtual drone sensor",
    "about above across after again against always among around because before behind below beside between beyond during every except often never maybe quite rather really since still though through together toward under until upon very while within without",
    "able active afraid alive alone ancient awake aware basic bright broken central certain cheap common correct dark dear deep different direct double dry empty equal exact famous final fine flat free friendly full future general great green ground",
    "habit handle harvest heavy height hobby honest humor hurry island jacket jelly jewel joke judge juice jungle kettle kingdom kitten ladder language laugh lesson level liquid lizard local lucky machine marble market meadow member memory middle mirror model moment monster motion museum mystery narrow native nature needle noble normal notice object ocean orbit order palace parade pebble pencil planet pocket polite powder puzzle quarter rabbit random reason riddle ripple rocket safety sail scale scarf shadow signal silver simple skill sledge smooth spark spirit square stable statue stripe sudden summit supper symbol talent temple thread thunder ticket tiny tunnel unicorn velvet village volume voyage wander whisper wizard wonder yellow zigzag"
  ];

  private static readonly KO_SENTENCES = [
    "가는 말이 고와야 오는 말이 곱다.", "낮말은 새가 듣고 밤말은 쥐가 듣는다.", "세 살 버릇 여든까지 간다.", "티끌 모아 태산.", "천 리 길도 한 걸음부터.",
    "백지장도 맞들면 낫다.", "소 잃고 외양간 고친다.", "원숭이도 나무에서 떨어진다.", "고래 싸움에 새우 등 터진다.", "개구리 올챙이 적 생각 못 한다.",
    "돌다리도 두들겨 보고 건너라.", "발 없는 말이 천 리 간다.", "아니 땐 굴뚝에 연기 날까.", "우물 안 개구리.", "콩 심은 데 콩 나고 팥 심은 데 팥 난다.",
    "하늘이 무너져도 솟아날 구멍이 있다.", "호랑이도 제 말 하면 온다.", "등잔 밑이 어둡다.", "빈 수레가 요란하다.", "벼는 익을수록 고개를 숙인다.",
    "작은 고추가 더 맵다.", "윗물이 맑아야 아랫물이 맑다.", "열 번 찍어 안 넘어가는 나무 없다.", "공든 탑이 무너지랴.", "구슬이 서 말이라도 꿰어야 보배.",
    "급할수록 돌아가라.", "꿩 먹고 알 먹는다.", "누워서 떡 먹기.", "도토리 키 재기.", "뛰는 놈 위에 나는 놈 있다.",
    "말 한마디로 천 냥 빚을 갚는다.", "믿는 도끼에 발등 찍힌다.", "바늘 도둑이 소도둑 된다.", "배보다 배꼽이 더 크다.", "보기 좋은 떡이 먹기도 좋다.",
    "사공이 많으면 배가 산으로 간다.", "서당 개 삼 년이면 풍월을 읊는다.", "쇠뿔도 단김에 빼라.", "시작이 반이다.", "아는 길도 물어 가라.",
    "어물전 망신은 꼴뚜기가 시킨다.", "지렁이도 밟으면 꿈틀한다.", "제 눈에 안경.", "가랑비에 옷 젖는 줄 모른다.", "같은 값이면 다홍치마.",
    "고생 끝에 낙이 온다.", "그림의 떡.", "남의 떡이 더 커 보인다.", "닭 쫓던 개 지붕 쳐다본다.", "될성부른 나무는 떡잎부터 알아본다.",
    "마른하늘에 날벼락.", "먹기는 혼자 먹어도 일은 혼자 못 한다.", "방귀 뀐 놈이 성낸다.", "병 주고 약 준다.", "비 온 뒤에 땅이 굳어진다.",
    "산 넘어 산이다.", "세월은 사람을 기다리지 않는다.", "수박 겉 핥기.", "식은 죽 먹기.", "싼 것이 비지떡.",
    "약방에 감초.", "엎드려 절 받기.", "옷이 날개다.", "울며 겨자 먹기.", "웃는 얼굴에 침 못 뱉는다.",
    "자라 보고 놀란 가슴 솥뚜껑 보고 놀란다.", "잘되면 제 탓 못되면 조상 탓.", "찬물도 위아래가 있다.", "친구 따라 강남 간다.", "핑계 없는 무덤 없다.",
    "오늘도 바른 자세로 천천히 정확하게 칩니다.", "손가락은 기본 자리에 가볍게 올려놓아요.", "틀린 글자는 바로 고치면 됩니다.", "아침 햇살이 교실 창가를 비춥니다.", "운동장에서 친구들이 공을 찹니다.",
    "도서관은 조용히 책을 읽는 곳입니다.", "점심시간에는 급식을 맛있게 먹어요.", "비가 오는 날에는 우산을 챙깁니다.", "우리 반은 서로 돕고 배려합니다.", "꾸준히 연습하면 실력이 늘어요.",
    "컴퓨터를 쓴 뒤에는 꼭 로그아웃합니다.", "비밀번호는 다른 사람에게 알려 주지 않아요.", "인터넷에서 본 정보는 출처를 확인합니다.", "다른 사람의 글을 쓸 때는 출처를 밝힙니다.", "화면을 오래 보면 눈을 잠깐 쉬게 해 주세요.",
    "작은 실수에도 웃으며 다시 도전해요.", "별이 빛나는 밤하늘을 올려다봅니다.", "봄이 오면 개나리와 진달래가 핍니다.", "가을 하늘은 높고 푸릅니다.", "겨울에는 따뜻한 차 한 잔이 좋아요.",
    "운석이 떨어지기 전에 빨리 쳐 주세요.", "정확하게 치는 것이 빠르게 치는 것보다 먼저입니다.", "한글은 세종대왕이 만든 글자입니다.", "우리 학교 도서관에는 책이 많아요.", "오늘 배운 내용을 공책에 정리합니다.",
    "자전거를 탈 때는 헬멧을 씁니다.", "횡단보도에서는 좌우를 살피고 건넙니다.", "물을 아껴 쓰면 지구가 웃어요.", "쓰레기는 분리해서 버립니다.", "나무를 심으면 공기가 맑아집니다."
  ];

  private static readonly EN_SENTENCES = [
    "Practice makes perfect.", "Time flies like an arrow.", "Better late than never.", "Easy come, easy go.", "No pain, no gain.",
    "Every cloud has a silver lining.", "Actions speak louder than words.", "All that glitters is not gold.", "A friend in need is a friend indeed.", "Look before you leap.",
    "Rome was not built in a day.", "The early bird catches the worm.", "Two heads are better than one.", "Where there is a will, there is a way.", "Slow and steady wins the race.",
    "Honesty is the best policy.", "Knowledge is power.", "Do not judge a book by its cover.", "Birds of a feather flock together.", "Many hands make light work.",
    "Seeing is believing.", "Haste makes waste.", "When in Rome, do as the Romans do.", "It is no use crying over spilt milk.", "Out of sight, out of mind.",
    "A picture is worth a thousand words.", "The pen is mightier than the sword.", "Laughter is the best medicine.", "Every dog has its day.", "Still waters run deep.",
    "Strike while the iron is hot.", "Barking dogs seldom bite.", "Fortune favors the bold.", "Necessity is the mother of invention.", "Health is better than wealth.",
    "A journey of a thousand miles begins with a single step.", "Never put off till tomorrow what you can do today.", "An apple a day keeps the doctor away.", "Little strokes fell great oaks.", "Make hay while the sun shines.",
    "The sun rises in the east.", "I read a book every night.", "We play soccer after school.", "My cat sleeps on the sofa.", "The sky is clear and blue today.",
    "Please close the door quietly.", "She likes to draw pictures of birds.", "He runs fast in the morning.", "Our class has twenty students.", "Let us clean the classroom together.",
    "I want to be a scientist someday.", "The library opens at nine.", "Turn off the light when you leave.", "We learn something new every day.", "My best friend lives next door.",
    "Keep your password a secret.", "Check the facts before you share.", "Type slowly and correctly first.", "Rest your eyes after using the screen.", "Save your work before you close it.",
    "The moon is bright tonight.", "Stars shine in the dark sky.", "A small rocket flew into space.", "The meteor is falling fast.", "Shoot the meteor before it lands.",
    "Spring brings new flowers.", "It is very hot in summer.", "Leaves turn red in autumn.", "Snow covers the hills in winter.", "Rain helps the plants grow.",
    "Thank you for your help.", "I am sorry I was late.", "Can you say that again, please?", "Nice to meet you.", "Have a wonderful day.",
    "Water boils at one hundred degrees.", "The earth goes around the sun.", "Bees make sweet honey.", "Fish swim in the river.", "Trees give us fresh air.",
    "Reading opens the door to new worlds.", "Mistakes help us learn.", "Kind words can change a day.", "Small steps lead to big goals.", "Every expert was once a beginner."
  ];

  private static unique(list: readonly string[], keep: (word: string) => boolean): readonly string[] {
    return Array.from(new Set(list.flatMap((line) => line.split(/\s+/)).filter((word) => word && keep(word))));
  }

  static readonly KO_WORDS: readonly string[] = MeteorWordBank.unique(MeteorWordBank.KO_SOURCE, (word) => { const n = Array.from(word).length; return n >= 2 && n <= 5; });
  static readonly EN_WORDS: readonly string[] = MeteorWordBank.unique(MeteorWordBank.EN_SOURCE, (word) => /^[a-z]{2,11}$/.test(word));
  static readonly KO_LINES: readonly string[] = Array.from(new Set(MeteorWordBank.KO_SENTENCES));
  static readonly EN_LINES: readonly string[] = Array.from(new Set(MeteorWordBank.EN_SENTENCES));
}
