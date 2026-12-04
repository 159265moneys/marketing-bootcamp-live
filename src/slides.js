export const chapters = {
  "intro": "オリエン",
  "landscape": "全体像と施策設計",
  "mind": "思考法とターゲット理解",
  "expression": "広告表現",
  "technology": "Web・Git・AI",
  "practice": "サービス制作・集客運用"
};

export const slides = [
  {
    "id": "cover",
    "chapter": "intro",
    "kind": "hero",
    "theme": "cinema",
    "title": "マーケオンボーディング",
    "sub": "サービス設計からHP制作、計測・広告配信の準備まで。",
    "headline": [
      "マーケオンボーディング",
      "MARKETING"
    ],
    "eyebrow": "市場調査・サービス設計・AI制作",
    "baseline": "HP / 決済 / LINE / CRM"
  },
  {
    "id": "goal",
    "chapter": "intro",
    "kind": "goal",
    "theme": "dark",
    "title": "集客開始までの\n手順",
    "items": [
      "市場・競合調査",
      "サービス設計",
      "HP・CRMの制作",
      "計測・広告配信"
    ]
  },
  {
    "id": "contents",
    "chapter": "intro",
    "kind": "contents",
    "theme": "paper",
    "title": "オンボーディングでやること",
    "items": [
      "マーケの全体像と施策設計",
      "思考法とターゲット理解",
      "広告のコピーとデザイン",
      "Web・Git・AIの基礎",
      "サービス制作と集客運用"
    ]
  },
  {
    "id": "chapter-landscape",
    "chapter": "landscape",
    "kind": "chapter",
    "theme": "cinema",
    "number": "01",
    "english": "SURVEY",
    "title": "全体像と施策設計",
    "scene": "desert"
  },
  {
    "id": "channels",
    "chapter": "landscape",
    "kind": "channels",
    "theme": "paper",
    "title": "そもそもマーケって\n何すんの？",
    "items": [
      "オーガニック認知",
      "コンテンツマーケ",
      "CRM",
      "運用型広告",
      "ブランド広告",
      "ブランディング"
    ]
  },
  {
    "id": "organic",
    "chapter": "landscape",
    "kind": "organic",
    "theme": "paper",
    "title": "オーガニック認知と\nコンテンツマーケ",
    "groups": [
      [
        "オーガニック認知",
        [
          "SNSオーガニック",
          "SEO / AIO",
          "Indeedなどの採用媒体",
          "Pinterestハック"
        ]
      ],
      [
        "コンテンツ",
        [
          "イベント / セミナー",
          "ウェビナー",
          "ホワイトペーパー",
          "無料プレゼント / 診断"
        ]
      ]
    ],
    "source": [
      "1-1",
      "1-2"
    ]
  },
  {
    "id": "crm",
    "chapter": "landscape",
    "kind": "crm",
    "theme": "dark",
    "title": "顧客とのやり取りを\n管理する",
    "items": [
      "Lステ",
      "LINE",
      "Salesforce",
      "HubSpot"
    ],
    "source": [
      "1-3"
    ]
  },
  {
    "id": "advertising",
    "chapter": "landscape",
    "kind": "advertising",
    "theme": "paper",
    "title": "運用型広告と\nブランド広告",
    "groups": [
      [
        "運用型広告",
        [
          "Meta / TikTok / X",
          "リスティング / ディスプレイ",
          "OpenAI / ゲーム他"
        ]
      ],
      [
        "ブランド広告",
        [
          "TVer / テレビ",
          "バス広告 / 電車の中吊り広告",
          "サイネージ / タクシー",
          "プレスリリース"
        ]
      ]
    ],
    "source": [
      "1-4",
      "1-5"
    ]
  },
  {
    "id": "brand",
    "chapter": "landscape",
    "kind": "brand",
    "theme": "dark",
    "title": "ブランディングの\n施策",
    "items": [
      "YouTube / podcast",
      "スポンサー / 協賛",
      "ふるさと納税の被リンク",
      "SDGs / がん協会",
      "＋ メディア"
    ],
    "source": [
      "1-6"
    ]
  },
  {
    "id": "metrics",
    "chapter": "landscape",
    "kind": "metrics",
    "theme": "paper",
    "title": "頻出するマーケ指標",
    "groups": [
      [
        "広告指標",
        [
          "CV / CPC / CT",
          "CTR / CVR / CPA",
          "imp / リーチ",
          "CPM / CPO"
        ]
      ],
      [
        "目標指標",
        [
          "KPI",
          "KGI"
        ]
      ],
      [
        "収益指標",
        [
          "ROAS",
          "ROI"
        ]
      ]
    ],
    "sub": "意味が分かれば、丸暗記はいらん。",
    "source": [
      "2-1",
      "2-2",
      "2-3"
    ]
  },
  {
    "id": "funnel",
    "chapter": "landscape",
    "kind": "funnel",
    "theme": "paper",
    "title": "ファネルと\n歩留まり率",
    "items": [
      "認知",
      "比較",
      "CV",
      "継続"
    ],
    "sub": "検索からの認知：SEO / AIO",
    "source": [
      "2-4",
      "2-5"
    ]
  },
  {
    "id": "economics",
    "chapter": "landscape",
    "kind": "economics",
    "theme": "dark",
    "title": "客1人の獲得に\nいくら使えるか",
    "groups": [
      [
        "LTV",
        "顧客1人から取引全体で得る利益"
      ],
      [
        "CAC",
        "新規顧客1人あたりの獲得費用"
      ],
      [
        "粗利",
        "売上から売上原価を引いた金額"
      ],
      [
        "許容CPA",
        "成果1件に使える広告費の上限"
      ]
    ],
    "source": [
      "3-1"
    ]
  },
  {
    "id": "planning",
    "chapter": "landscape",
    "kind": "planning",
    "theme": "paper",
    "title": "施策の実行条件を決める",
    "groups": [
      [
        "条件",
        "予算 / サービス / 拡大速度"
      ],
      [
        "採算",
        "損益分岐 / ROAS / 回収時期"
      ],
      [
        "実行",
        "期限 / 工数 / 責任者"
      ],
      [
        "判定",
        "KPI / KGI / テスト / 失敗の基準"
      ]
    ],
    "source": [
      "3-2"
    ]
  },
  {
    "id": "chapter-mind",
    "chapter": "mind",
    "kind": "chapter",
    "theme": "cinema",
    "number": "02",
    "english": "THINKING",
    "title": "思考法とターゲット理解",
    "scene": "board"
  },
  {
    "id": "concept",
    "chapter": "mind",
    "kind": "concept",
    "theme": "dark",
    "title": "心理効果は\n概念で覚える",
    "items": [
      "名前を覚えるだけでは、相手に合わせて使えない。",
      "相手が今どう考えているかを読む。"
    ],
    "sub": "自分が陥るバイアスは、名前を覚えて気づけるようにする。",
    "source": [
      "4-1"
    ]
  },
  {
    "id": "why",
    "chapter": "mind",
    "kind": "why",
    "theme": "red",
    "title": "なぜ？",
    "groups": [
      [
        "こいつムカつくな",
        "何に反応している？"
      ],
      [
        "言葉？ それとも話し方？",
        "なぜそう感じる？"
      ],
      [
        "背景や性格は？",
        "似た人をどんなタイプに分けられる？"
      ]
    ],
    "sub": "「なぜ？」を最低3段掘り下げる",
    "source": [
      "4-3"
    ]
  },
  {
    "id": "curiosity",
    "chapter": "mind",
    "kind": "curiosity",
    "theme": "dark",
    "title": "好奇心と\n情報収集",
    "groups": [
      [
        "対象を絞る",
        "対象を絞り、その人に通じる訴求を考える。"
      ],
      [
        "知る範囲を広げる",
        "知らない分野にも触れ、疑問が出たら調べる。"
      ]
    ],
    "sub": "SNS・動画・漫画の情報を保存する。ジャンルごとにアカウントを分ける。",
    "source": [
      "4-4",
      "4-5"
    ]
  },
  {
    "id": "thinking",
    "chapter": "mind",
    "kind": "thinking",
    "theme": "paper",
    "title": "ロジカルシンキング",
    "groups": [
      [
        "判断",
        "結論の理由をロジックで説明する。"
      ],
      [
        "整理",
        "説明すると考えが整理される。"
      ],
      [
        "定着",
        "エビングハウスの忘却曲線\n詰められた体験は記憶に残る。"
      ]
    ],
    "sub": "復習しないと忘れる。思考法は日常で繰り返し使う。",
    "source": [
      "4-2",
      "4-6"
    ]
  },
  {
    "id": "literacy",
    "chapter": "mind",
    "kind": "literacy",
    "theme": "paper",
    "title": "3行読めたら\n素晴らしい方",
    "sub": "自分の知識を前提に書かない。",
    "items": [
      "ペルソナ設計",
      "漢字を減らす",
      "音節で区切る",
      "相手が好きな言葉"
    ],
    "source": [
      "5-1",
      "5-2"
    ]
  },
  {
    "id": "triggers",
    "chapter": "mind",
    "kind": "triggers",
    "theme": "dark",
    "title": "共感しても\nCVしないことがある",
    "sub": "女脳・男脳。購買意欲が上がるのはどんな時か。",
    "groups": [
      [
        "女",
        "対外羨望 / 恋愛"
      ],
      [
        "男",
        "明確なベネフィット"
      ]
    ],
    "source": [
      "5-3"
    ]
  },
  {
    "id": "decisions",
    "chapter": "mind",
    "kind": "decisions",
    "theme": "paper",
    "title": "意思決定までの時間",
    "groups": [
      [
        "2C",
        "勢いと感情に\n訴える",
        [
          "焦燥 / 値下げ / 限定",
          "今買う理由を示す"
        ]
      ],
      [
        "2B",
        "採算を示して\n安心させる",
        [
          "複数人が検討し、決裁まで1ヶ月かかる場合もある",
          "根拠と実績を示し、関係者を納得させる"
        ]
      ]
    ],
    "source": [
      "5-4"
    ]
  },
  {
    "id": "motivation",
    "chapter": "mind",
    "kind": "motivation",
    "theme": "paper",
    "title": "欲求と動機",
    "groups": [
      [
        "欲求",
        [
          "一次欲求",
          "深層心理"
        ]
      ],
      [
        "動機",
        [
          "内発的動機",
          "外発的動機"
        ]
      ]
    ],
    "source": [
      "5-5",
      "5-6"
    ]
  },
  {
    "id": "psychology",
    "chapter": "mind",
    "kind": "psychology",
    "theme": "paper",
    "title": "心理学の使い分け",
    "groups": [
      [
        "相手に使う",
        [
          "ウィンザー",
          "カリギュラ",
          "ハロー",
          "ダブルバインド",
          "ラポール形成",
          "ドアインザフェイス",
          "同調、縛り"
        ]
      ],
      [
        "自分を守る",
        [
          "コンコルド",
          "認知的不協和の解消",
          "生存者バイアス"
        ]
      ]
    ],
    "source": [
      "6-1",
      "6-2"
    ]
  },
  {
    "id": "chapter-expression",
    "chapter": "expression",
    "kind": "chapter",
    "theme": "cinema",
    "number": "03",
    "english": "DESIGN",
    "title": "広告表現",
    "scene": "relief"
  },
  {
    "id": "numbers",
    "chapter": "expression",
    "kind": "numbers",
    "theme": "dark",
    "title": "数字の使い方",
    "sub": "数字は嘘をつかないが、嘘つきは数字を使う。やりすぎると胡散臭い。",
    "source": [
      "7-1"
    ]
  },
  {
    "id": "design",
    "chapter": "expression",
    "kind": "design",
    "theme": "paper",
    "title": "視線誘導の実演",
    "items": [
      "余白",
      "色統制",
      "視線誘導Z"
    ],
    "source": [
      "7-3",
      "7-4"
    ]
  },
  {
    "id": "offer",
    "chapter": "expression",
    "kind": "offer",
    "theme": "red",
    "title": "購入条件を決める",
    "items": [
      "価格",
      "特典",
      "保証",
      "限定"
    ],
    "source": [
      "7-5"
    ],
    "topic": "オファー設計"
  },
  {
    "id": "lp",
    "chapter": "expression",
    "kind": "lp",
    "theme": "paper",
    "title": "LPに載せる情報と順番",
    "items": [
      "FVキャッチ",
      "自分ごと化 / BA",
      "ネガ / 否定・救済",
      "明るい未来 / ベネフィット",
      "根拠 / 信頼 / 権威",
      "実績",
      "他の人も / 成功事例インタビュー",
      "限定 / 時間 / 焦燥"
    ],
    "source": [
      "7-6"
    ]
  },
  {
    "id": "video",
    "chapter": "expression",
    "kind": "video",
    "theme": "dark",
    "title": "動画CRの構成",
    "items": [
      "冒頭一言",
      "本編",
      "CTA"
    ],
    "source": [
      "7-7"
    ]
  },
  {
    "id": "rules",
    "chapter": "expression",
    "kind": "rules",
    "theme": "paper",
    "title": "法規と媒体審査",
    "items": [
      "景表法",
      "ステマ規制",
      "特商法",
      "職安法"
    ],
    "source": [
      "7-2"
    ]
  },
  {
    "id": "chapter-technology",
    "chapter": "technology",
    "kind": "chapter",
    "theme": "cinema",
    "number": "04",
    "english": "BUILD",
    "title": "Web・Git・AI",
    "scene": "board"
  },
  {
    "id": "web",
    "chapter": "technology",
    "kind": "web",
    "theme": "paper",
    "title": "Web制作の基礎知識",
    "groups": [
      [
        "画面側（フロント）",
        "HTML / CSS / JavaScript",
        [
          "画面側",
          "（フロント）"
        ]
      ],
      [
        "処理側（バック）",
        "Java / PHP / Ruby / Python",
        [
          "処理側",
          "（バック）"
        ]
      ],
      [
        "実行環境・フレームワーク",
        "Node.js / Next.js",
        [
          "実行環境・",
          "フレームワーク"
        ]
      ],
      [
        "サーバ・クラウド",
        "AWS / Vercel / Render",
        [
          "サーバ・",
          "クラウド"
        ]
      ]
    ],
    "sub": "OS：iOS / macOS / Windows / Linux\nファイル転送：FTP",
    "source": [
      "8-1",
      "8-2",
      "8-3",
      "8-4"
    ]
  },
  {
    "id": "git-and-github",
    "chapter": "technology",
    "kind": "gitcompare",
    "theme": "dark",
    "title": "GitとGitHubの違い",
    "groups": [
      [
        "Git",
        "ファイルの変更履歴を管理するツール",
        "自分のPCで履歴を記録"
      ],
      [
        "GitHub",
        "リポジトリを共有するサービス",
        "コードと変更履歴をチームで共有"
      ]
    ],
    "addition": "git"
  },
  {
    "id": "repository",
    "chapter": "technology",
    "kind": "repository",
    "theme": "paper",
    "title": "リポジトリって\n何？",
    "sub": "ファイルと変更履歴をまとめて管理する場所。",
    "addition": "git"
  },
  {
    "id": "commit-push",
    "chapter": "technology",
    "kind": "gitflow",
    "theme": "paper",
    "title": "commitとpushの違い",
    "addition": "git"
  },
  {
    "id": "git-commands",
    "chapter": "technology",
    "kind": "commands",
    "theme": "dark",
    "title": "変更をGitHubに\n反映する手順",
    "sub": "作成済みリポジトリの例",
    "addition": "git"
  },
  {
    "id": "github-pages",
    "chapter": "technology",
    "kind": "pages",
    "theme": "paper",
    "title": "GitHub Pagesで\nサイトを公開する",
    "sub": "公開元のブランチを設定すると、pushした変更がサイトに反映される。",
    "addition": "git"
  },
  {
    "id": "security",
    "chapter": "technology",
    "kind": "security",
    "theme": "dark",
    "title": "AIを使うための\n基本用語",
    "items": [
      "ターミナル",
      "bash",
      "CLI",
      "API",
      "sudo",
      ".env"
    ],
    "sub": "シークレットキーはチャットに貼らない。",
    "extra": "ハッキング / セキュリティ / Cloudflare",
    "source": [
      "8-5",
      "9-3"
    ]
  },
  {
    "id": "prompt",
    "chapter": "technology",
    "kind": "prompt",
    "theme": "paper",
    "title": "「いい感じ」って\nどこをどう直すの？",
    "groups": [
      [
        "指示",
        "作りたいものと条件を書く"
      ],
      [
        "確認",
        "想定と違う箇所を挙げる"
      ],
      [
        "修正",
        "変える箇所と直し方を書く"
      ]
    ],
    "sub": "AIに作りたいものと修正箇所を具体的に伝える。",
    "source": [
      "9-1"
    ]
  },
  {
    "id": "research",
    "chapter": "technology",
    "kind": "research",
    "theme": "paper",
    "title": "AIで行う\n市場・競合調査",
    "items": [
      "市場",
      "競合",
      "ベンチマーク"
    ],
    "sub": "調査した競合・ベンチマークを元に、おもいきりパクらせる。",
    "source": [
      "9-2"
    ]
  },
  {
    "id": "chapter-practice",
    "chapter": "practice",
    "kind": "chapter",
    "theme": "cinema",
    "number": "05",
    "english": "PRACTICE",
    "title": "サービス制作・集客運用",
    "scene": "desert"
  },
  {
    "id": "before-after",
    "chapter": "practice",
    "kind": "ba",
    "theme": "paper",
    "title": "astoraで\nスライドを作り直す"
  },
  {
    "id": "hundred",
    "chapter": "practice",
    "kind": "hundred",
    "theme": "red",
    "title": "訴求100本ノック",
    "items": [
      "静止画CRの1枚目",
      "Lステ配信タイトル",
      "スカウトタイトル",
      "LPのFV",
      "動画CRの冒頭一言"
    ],
    "source": [
      "10-1",
      "10-2",
      "10-3",
      "10-4",
      "10-5"
    ]
  },
  {
    "id": "testing",
    "chapter": "practice",
    "kind": "testing",
    "theme": "paper",
    "title": "条件を1つずつ変えて\nテストする",
    "items": [
      "仮説",
      "1変数テスト",
      "判定基準"
    ],
    "sub": "採点基準を決め、良い例・悪い例を比べる。",
    "source": [
      "10-6",
      "10-7"
    ]
  },
  {
    "id": "service",
    "chapter": "practice",
    "kind": "service",
    "theme": "paper",
    "title": "市場・競合調査から\nサービスを設計する",
    "items": [
      "市場調査",
      "競合調査",
      "サービス設計"
    ],
    "source": [
      "11-1"
    ]
  },
  {
    "id": "making",
    "chapter": "practice",
    "kind": "making",
    "theme": "dark",
    "title": "HPからCRMまで\nAIで作成する",
    "items": [
      "HP",
      "決済",
      "LINE",
      "SNS",
      "コンテンツ",
      "ステップ配信",
      "CRM"
    ],
    "sub": "",
    "source": [
      "11-2"
    ]
  },
  {
    "id": "deployment",
    "chapter": "practice",
    "kind": "deployment",
    "theme": "paper",
    "title": "制作の自動化と\nWebサイトの公開",
    "groups": [
      [
        "制作作業の自動化",
        "Claude / astora",
        "スリープ防止：caffeinate"
      ],
      [
        "公開先・ドメイン",
        "Vercel / Render",
        "サーバ：Xserver / ドメイン：お名前.com"
      ]
    ],
    "source": [
      "11-3",
      "11-4"
    ]
  },
  {
    "id": "measurement",
    "chapter": "practice",
    "kind": "measurement",
    "theme": "paper",
    "title": "CV計測と\n広告配信の設定",
    "groups": [
      [
        "計測",
        [
          "CV定義",
          "GA4 / GTM",
          "ピクセル",
          "UTM"
        ]
      ],
      [
        "広告管理画面",
        [
          "キャンペーン構造",
          "オーディエンス",
          "入稿",
          "予算設定"
        ]
      ]
    ],
    "source": [
      "11-5",
      "11-6"
    ]
  },
  {
    "id": "finish",
    "chapter": "practice",
    "kind": "finish",
    "theme": "cinema",
    "title": "翌日から\n集客運用を始める",
    "items": [
      "毎日見る数字",
      "異常値の判断"
    ],
    "sub": "",
    "source": [
      "11-7",
      "11-8"
    ],
    "eyebrow": "オンボーディングのゴール"
  }
];
