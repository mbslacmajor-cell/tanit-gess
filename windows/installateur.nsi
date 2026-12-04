; TANIT-GESS – installateur Windows (NSIS, compilable sous Windows ou Linux avec makensis)
;   makensis -DVERSION=3.0.0 -DSOURCE=dist\win-unpacked -DSORTIE=dist\TANIT-GESS_Installation.exe installateur.nsi
Unicode true
!include "MUI2.nsh"

!ifndef VERSION
  !define VERSION "3.0.0"
!endif
!ifndef SOURCE
  !define SOURCE "dist\win-unpacked"
!endif
!ifndef SORTIE
  !define SORTIE "dist\TANIT-GESS_Installation.exe"
!endif

!define NOM "TANIT-GESS"
!define EDITEUR "TANIT SECURITY S.A.R.L"
!define CLE_DESINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\TANIT-GESS"

Name "${NOM}"
OutFile "${SORTIE}"
InstallDir "$LOCALAPPDATA\Programs\TANIT-GESS"
InstallDirRegKey HKCU "Software\TANIT-GESS" "Dossier"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${EDITEUR}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${NOM}"
VIAddVersionKey "CompanyName" "${EDITEUR}"
VIAddVersionKey "FileDescription" "Installation de ${NOM}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "${EDITEUR}"

!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\TANIT-GESS.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Lancer TANIT-GESS"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

Section "TANIT-GESS" SecPrincipal
  ; fermer une version ouverte avant de la remplacer
  nsExec::Exec 'taskkill /F /IM TANIT-GESS.exe'
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}\*.*"
  File "/oname=tanit-gess.ico" "build\icon.ico"

  CreateDirectory "$SMPROGRAMS\TANIT-GESS"
  CreateShortcut "$SMPROGRAMS\TANIT-GESS\TANIT-GESS.lnk" "$INSTDIR\TANIT-GESS.exe" "" "$INSTDIR\tanit-gess.ico"
  CreateShortcut "$SMPROGRAMS\TANIT-GESS\Désinstaller TANIT-GESS.lnk" "$INSTDIR\Desinstaller.exe"
  CreateShortcut "$DESKTOP\TANIT-GESS.lnk" "$INSTDIR\TANIT-GESS.exe" "" "$INSTDIR\tanit-gess.ico"

  WriteUninstaller "$INSTDIR\Desinstaller.exe"
  WriteRegStr HKCU "Software\TANIT-GESS" "Dossier" "$INSTDIR"
  WriteRegStr HKCU "${CLE_DESINSTALL}" "DisplayName" "${NOM}"
  WriteRegStr HKCU "${CLE_DESINSTALL}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${CLE_DESINSTALL}" "Publisher" "${EDITEUR}"
  WriteRegStr HKCU "${CLE_DESINSTALL}" "DisplayIcon" "$INSTDIR\tanit-gess.ico"
  WriteRegStr HKCU "${CLE_DESINSTALL}" "UninstallString" '"$INSTDIR\Desinstaller.exe"'
  WriteRegDWORD HKCU "${CLE_DESINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${CLE_DESINSTALL}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM TANIT-GESS.exe'
  Delete "$DESKTOP\TANIT-GESS.lnk"
  RMDir /r "$SMPROGRAMS\TANIT-GESS"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${CLE_DESINSTALL}"
  DeleteRegKey HKCU "Software\TANIT-GESS"
  ; les données (connexion au serveur, saisies) restent dans %APPDATA%\tanit-gess-windows
SectionEnd
