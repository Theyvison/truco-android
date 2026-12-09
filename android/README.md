# Truco para Android

Este diretório contém o projeto Android nativo do app, criado com Capacitor.

## Pré-requisitos

- Node.js e npm
- JDK 21 configurado no `JAVA_HOME`
- Android Studio com o Android SDK 37 instalado

## Preparar os arquivos do app

No PowerShell, na pasta raiz do repositório (um nível acima de `android`), execute:

```powershell
npm install
npm run android:sync
```

O comando de sync copia `index.html`, `style.css` e `script.js` para os assets
do app Android. Rode-o novamente sempre que alterar esses arquivos.

## Gerar o APK de depuração

A partir da pasta raiz do repositório, execute:

```powershell
.\android\gradlew.bat assembleDebug
```

O APK será gerado em:

```text
android\app\build\outputs\apk\debug\app-debug.apk
```

Este é um APK de depuração, adequado para testes. Para publicar na Play Store,
é necessário configurar uma chave de assinatura e gerar uma versão de release.
