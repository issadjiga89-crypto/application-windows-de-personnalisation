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
  !insertmacro nacreRestore
!macroend
!macro customUnInit
  !insertmacro nacreRestore
!macroend
!macro customUnInstall
  !insertmacro nacreRestore
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.nacre.desktop"
!macroend
