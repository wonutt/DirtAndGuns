import * as THREE from "three";

export function createGuitar() {
    const guitar = new THREE.Group();
    guitar.name = "Opheleia's guitar";
    const lacquer = new THREE.MeshStandardMaterial({color:0x953951,roughness:.46});
    const wood = new THREE.MeshStandardMaterial({color:0x4d2b25,roughness:.67});
    const cream = new THREE.MeshStandardMaterial({color:0xf1d3a0,roughness:.54});
    const metal = new THREE.MeshStandardMaterial({color:0xc2bec1,metalness:.45,roughness:.42});
    const body = new THREE.Shape();
    body.moveTo(-.20,.024);
    body.lineTo(-.275,.114);
    body.lineTo(-.227,.165);
    body.lineTo(-.143,.141);
    body.lineTo(-.085,.092);
    body.lineTo(.012,.093);
    body.lineTo(.092,.145);
    body.lineTo(.128,.112);
    body.lineTo(.078,.053);
    body.lineTo(.105,-.012);
    body.lineTo(.06,-.069);
    body.lineTo(-.041,-.070);
    body.lineTo(-.134,-.116);
    body.lineTo(-.229,-.079);
    body.closePath();

    const attach = (geometry, material, x, y, z) => {
        const mesh = new THREE.Mesh(geometry,material);
        mesh.position.set(x,y,z);
        guitar.add(mesh);
    };
    attach(new THREE.ExtrudeGeometry(body,{depth:.046,bevelThickness:.008,bevelSize:.008,bevelSegments:1}),
        lacquer,0,0,-.028);
    attach(new THREE.BoxGeometry(.092,.084,.006),cream,-.031,.035,.023);
    attach(new THREE.BoxGeometry(.034,.081,.012),metal,-.132,.025,.024);
    attach(new THREE.BoxGeometry(.35,.065,.025),wood,.225,.028,.014);
    attach(new THREE.BoxGeometry(.10,.078,.037),wood,.438,.028,.016);
    const fret = new THREE.BoxGeometry(.005,.063,.002);
    for (let i=0;i<9;i++) attach(fret,metal,.127+i*.027,.029,.027);
    const string = new THREE.BoxGeometry(.59,.002,.002);
    for (let i=0;i<6;i++) {
        attach(string,metal,.168,.008+i*.008,.032);
        attach(new THREE.BoxGeometry(.012,.020,.028),metal,.408+(i%3)*.024,i<3 ? -.017 : .073,.018);
    }
    return guitar;
}
