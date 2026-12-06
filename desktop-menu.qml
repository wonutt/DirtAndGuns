import QtQuick
import QtQuick.Window
import QtWebEngine

Window {
    width: 1120
    height: 680
    minimumWidth: 480
    minimumHeight: 440
    visible: true
    title: "Dirt&Guns"
    color: "#19100b"

    WebEngineView {
        anchors.fill: parent
        url: Qt.resolvedUrl(String(Qt.application.arguments[Qt.application.arguments.length - 1]))
        backgroundColor: "#19100b"
        settings.playbackRequiresUserGesture: false
        onTitleChanged: if (title === "Dirt&Guns closed") Qt.quit()
    }
}
