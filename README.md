# mood-time-operations

MOODTIME の YouTube チャンネルを分析するためのダッシュボードです。Google アカウントでログインすると、YouTube Data API / YouTube Analytics API から実データを取得し、視聴回数・総再生時間・登録者増減・推定収益・動画別パフォーマンスを可視化します。

## 技術スタック

- Next.js 16 (App Router) + TypeScript
- NextAuth.js (Auth.js) v5 — Google OAuth
- googleapis — YouTube Data API v3 / YouTube Analytics API v2
- Tailwind CSS / Recharts

## セットアップ

### 1. Google Cloud の設定

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成(または既存のものを使用)。
2. 「APIとサービス」→「ライブラリ」で以下を有効化する。
   - YouTube Data API v3
   - YouTube Analytics API
3. 「APIとサービス」→「認証情報」で OAuth 2.0 クライアント ID(ウェブアプリケーション)を作成。
   - 承認済みのリダイレクト URI に `http://localhost:3000/api/auth/callback/google`(本番環境では実際のドメインも追加)を登録。
4. 「OAuth 同意画面」でテストユーザーとして、分析対象の YouTube チャンネルを管理する Google アカウントを追加(公開審査前のアプリの場合)。

推定収益(`estimatedRevenue`)は YouTube パートナープログラムに参加し、収益化されているチャンネルの管理者アカウントでログインした場合のみ取得できます。権限がない場合、ダッシュボードは自動的に収益を除いた指標にフォールバックします。

### 2. 環境変数

`.env.example` を `.env.local` にコピーして値を設定してください。

```bash
cp .env.example .env.local
```

| 変数 | 説明 |
| --- | --- |
| `AUTH_SECRET` | NextAuth のセッション暗号化用シークレット。`openssl rand -base64 32` で生成 |
| `AUTH_GOOGLE_ID` | Google OAuth クライアント ID |
| `AUTH_GOOGLE_SECRET` | Google OAuth クライアントシークレット |

### 3. 起動

```bash
npm install
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開き、「Google でログイン」からアクセス権を持つ YouTube チャンネルの Google アカウントでログインしてください。

### Windows: ワンクリック起動

`npm install` を一度実行した後、`start.bat` を一度ダブルクリックすれば、専用アイコン付きの「Moodscope」ショートカットがデスクトップに自動作成されます(手動でのアイコン設定は不要)。

以降はそのショートカットをダブルクリックするだけで、`git pull`(最新コードの取得)→ 依存パッケージの更新 → サーバー起動 → ブラウザでのアクセスまで、すべて自動で行われます。アップデートのたびに手元でコマンドを打つ必要はありません。

## 主な機能

- **KPIサマリー**: 期間内の視聴回数・総再生時間・登録者増減・推定収益
- **推移グラフ**: 日別の視聴回数の推移、登録者の増加/減少(曜日表示付き、土曜=青・日曜=赤で色分け)
- **動画別パフォーマンス**: 視聴回数・平均視聴時間・平均視聴率・高評価数・コメント数・推定収益(最大200本、表示する指標・検索・並べ替え・CSVエクスポートに対応)。インプレッション数・クリック率(CTR)はYouTube Analytics APIが外部に公開していないため取得できません(YouTube Studio内でのみ確認可能)
- **期間切り替え**: 過去7/28/90/365日間・全期間・年別・月別・カスタム(開始日〜終了日を指定)
- **前期間との比較**: KPIカードに直前の同じ長さの期間との増減率を表示(オン/オフ切り替え可能)
- **トラフィックソース**: 検索・おすすめ・再生リストなど流入元別の視聴回数内訳(オン/オフ切り替え可能)
- **地域別**: 視聴回数上位10ヶ国の内訳(オン/オフ切り替え可能)
- **曜日別パフォーマンス**: 選択期間内の曜日ごとの平均視聴回数(オン/オフ切り替え可能、土日は色分け)
- **急上昇ハイライト**: 前期間と比べて視聴回数が大きく伸びた動画に🔥バッジを表示(オン/オフ切り替え可能)
- **再生リスト別**: 再生リストごとの視聴回数内訳(オン/オフ切り替え可能)
- **視聴維持率**: 動画一覧の「維持率」リンクから、その動画の経過時間ごとの視聴維持率グラフを表示

## ディレクトリ構成

```
src/
  app/
    page.tsx                     # ログイン/ダッシュボードの出し分け
    api/auth/[...nextauth]/      # NextAuth ルートハンドラー
    api/analytics/overview/      # チャンネル概要・日別指標 API
    api/analytics/videos/        # 動画別パフォーマンス API
  components/
    login-view.tsx               # ログイン画面
    dashboard-client.tsx         # ダッシュボード本体(クライアントコンポーネント)
    providers.tsx                # SessionProvider ラッパー
  lib/
    youtube.ts                   # YouTube Data/Analytics API クライアント
    dateRange.ts                 # 期間計算ユーティリティ
  auth.ts                        # NextAuth 設定(Google OAuth, トークンリフレッシュ)
```
