
'use strict';

/************************************************
 * LIFF / Google Apps Script API 共通処理
 *
 * 対応GAS：homework_line_bot_improved.gs
 *
 * ・LIFF初期化の重複防止
 * ・IDトークンによる本人確認
 * ・API通信エラーへの対応
 * ・既存ページとの互換性
 ************************************************/

const GAS_URL = 'https://script.google.com/macros/s/AKfycby0tjXYVUWyPRwqs7r7PwJrrslfTCdZIeQmFwwT1JUfMF9N4a6XwXtgvMz-JDIzIt_mxQ/exec';

const API_LIFF_ID = '2008725002-jHJsEKRx';

let liffInitPromise = null;

/************************************************
 * LIFF初期化
 ************************************************/
function initLiff() {
  if (!window.liff) {
    return Promise.reject(
      new Error('LIFF SDKを読み込めません。')
    );
  }

  if (!liffInitPromise) {
    liffInitPromise = window.liff.init({
      liffId: API_LIFF_ID
    }).catch(error => {
      liffInitPromise = null;

      console.error('LIFF初期化エラー:', error);

      throw new Error(
        'LIFFの初期化に失敗しました。LIFF IDと公開設定を確認してください。'
      );
    });
  }

  return liffInitPromise;
}

/************************************************
 * IDトークン取得
 ************************************************/
async function getLiffIdToken() {
  await initLiff();

  if (!window.liff.isLoggedIn()) {
    window.liff.login({
      redirectUri: window.location.href
    });

    throw new Error(
      'LINEログイン画面へ移動しています。ログイン後にもう一度操作してください。'
    );
  }

  const idToken = window.liff.getIDToken();

  if (!idToken) {
    throw new Error(
      'LINEのIDトークンを取得できません。LIFFのopenidスコープを確認してください。'
    );
  }

  return idToken;
}

/************************************************
 * GASへPOST
 ************************************************/
async function post(data) {

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error(
      'APIに送信するデータが正しくありません。'
    );
  }

  if (
    typeof data.action !== 'string' ||
    !data.action.trim()
  ) {
    throw new Error(
      'APIのactionが指定されていません。'
    );
  }

  // 本人確認用IDトークンを取得
  const idToken = await getLiffIdToken();

  // 古いuserIdやidTokenは信用しない
  const requestData = { ...data };

  delete requestData.userId;
  delete requestData.idToken;

  requestData.idToken = idToken;

  let response;

  /************************************************
   * 通信
   ************************************************/
  try {

    response = await fetch(GAS_URL, {
      method: 'POST',

      // 不要なCORSプリフライトを避ける
      body: JSON.stringify(requestData),

      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'follow'
    });

  } catch (error) {

    console.error('GAS通信エラー:', error);

    throw new Error(
      'GASに接続できませんでした。インターネット接続、GASのURL、ウェブアプリの公開設定を確認してください。'
    );
  }

  /************************************************
   * 応答取得
   ************************************************/
  let responseText;

  try {

    responseText = await response.text();

  } catch (error) {

    console.error('GAS応答取得エラー:', error);

    throw new Error(
      'GASから応答を読み取れませんでした。'
    );
  }

  if (!response.ok) {
    throw new Error(
      'GASでHTTPエラーが発生しました（' +
      response.status +
      '）。'
    );
  }

  /************************************************
   * JSON解析
   ************************************************/
  let result;

  try {

    result = JSON.parse(responseText);

  } catch (error) {

    console.error(
      'GAS応答がJSONではありません:',
      responseText.slice(0, 500)
    );

    throw new Error(
      'GASからJSON以外の応答が返されました。GASのデプロイ先URLとアクセス権限を確認してください。'
    );
  }

  if (result === null || result === undefined) {
    throw new Error(
      'GASから空の応答が返されました。'
    );
  }

  /************************************************
   * サーバー側エラー確認
   ************************************************/
  if (
    !Array.isArray(result) &&
    typeof result === 'object' &&
    (result.ok === false || result.error)
  ) {
    throw new Error(
      result.error || 'GAS側の処理に失敗しました。'
    );
  }

  return result;
}

/************************************************
 * ユーザーID取得（互換用）
 *
 * 注意：
 * サーバー側の認証には使用しない。
 * 画面表示などにのみ使用する。
 ************************************************/
async function getUserId() {

  await initLiff();

  if (!window.liff.isLoggedIn()) {

    window.liff.login({
      redirectUri: window.location.href
    });

    throw new Error(
      'LINEログインが必要です。'
    );
  }

  let userId = null;

  try {

    const decoded =
      window.liff.getDecodedIDToken();

    if (decoded && decoded.sub) {
      userId = String(decoded.sub);
    }

  } catch (error) {

    console.warn(
      'IDトークンのユーザー情報を取得できませんでした:',
      error
    );
  }

  // 旧ページとの互換性
  if (
    !userId &&
    typeof window.liff.getContext === 'function'
  ) {

    const context = window.liff.getContext();

    if (context && context.userId) {
      userId = String(context.userId);
    }
  }

  if (!userId) {
    throw new Error(
      'LINEユーザーIDを取得できませんでした。openidスコープを確認してください。'
    );
  }

  return userId;
}

/************************************************
 * グローバル公開
 ************************************************/
window.initLiff = initLiff;
window.post = post;
window.getUserId = getUserId;
window.getLiffIdToken = getLiffIdToken;
