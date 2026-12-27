; Écran de bienvenue aux couleurs de Nacre, puis lancement automatique à la fin.
!define MUI_BGCOLOR "0A1630"
!define MUI_TEXTCOLOR "F1F5FB"
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Bienvenue dans Nacre"
  !define MUI_WELCOMEPAGE_TEXT "Un bureau en verre pour Windows 10 et 11.$\r$\n$\r$\n•  Un dock et une barre de menus élégants$\r$\n•  Des fonds d’écran vivants$\r$\n•  Un centre de contrôle complet$\r$\n•  Tes propres raccourcis clavier$\r$\n$\r$\nL’installation prend moins d’une minute. Nacre s’ouvre ensuite toute seule, et tu choisis ton style avec un aperçu en direct.$\r$\n$\r$\nTout redevient comme avant dès que tu quittes Nacre."
  !insertmacro MUI_PAGE_WELCOME
!macroend
; Pas de page finale : Nacre s'ouvre directement sur son parcours de bienvenue.
!macro customFinishPage
  Function .onInstSuccess
    ${ifNot} ${Silent}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
    ${endIf}
  FunctionEnd
!macroend

; Remet la barre des tâches et le bureau en état, même après un plantage ou une fermeture forcée.
!macro nacreRestore
  ${if} ${FileExists} "$INSTDIR\resources\native\NacreHost.exe"
    Push $0
    nsExec::Exec '"$INSTDIR\resources\native\NacreHost.exe" --restore'
    Pop $0
    Pop $0
  ${endIf}
!macroend
!macro customInstall
  SetAutoClose true
  !insertmacro nacreRestore
!macroend
!macro customUnInit
  !insertmacro nacreRestore
!macroend
!macro customUnInstall
  !insertmacro nacreRestore
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.nacre.desktop"
!macroend
