// Timed against the menu master. The media clock drives both the song and the performance.
const vocals = [
    [0, 1.06, 0.8], [1.06, 1.30, 1.2], [1.64, 3.08, 1.2], [3.08, 3.32, 0.8],
    [5.32, 6.00, 0.8], [6, 6.20, 0.8], [6.2, 6.72, 1.2],
    [6.72, 8.00, 0.8], [8, 8.42, 1.2], [8.42, 8.84, 1],
    [16.96, 17.64, 0.8], [17.64, 17.88, 1.2], [18.24, 18.40, 1.2], [18.4, 18.64, 0.8],
    [18.64, 19.60, 0.8], [19.6, 19.90, 0.8], [19.9, 20.12, 0.8], [20.12, 20.46, 0.8], [20.46, 20.60, 1.2], [20.6, 20.90, 1.2],
    [20.9, 21.38, 0.8], [21.38, 21.60, 1], [21.6, 21.90, 1.2], [21.9, 22.38, 1.2], [22.38, 22.58, 0.8], [22.58, 22.82, 1.2],
    [22.82, 23.68, 1.2], [23.68, 24.12, 0.8], [24.12, 24.48, 0.8], [24.48, 24.94, 1.2],
    [24.94, 25.34, 1.2], [25.34, 25.64, 0.8], [25.64, 26.06, 1.2], [26.06, 26.38, 1.2], [26.38, 26.96, 0.8], [26.96, 27.03, 1.2],
    [26.96, 27.44, 1.2], [27.44, 27.78, 0.8], [27.78, 28.10, 1], [28.1, 28.36, 0.8], [28.36, 28.66, 1.2], [28.66, 29.02, 1.2],
    [29.02, 29.38, 0.8], [29.38, 29.62, 0.8], [29.62, 29.80, 1.2], [29.8, 30.12, 1.2], [30.12, 30.24, 0.8], [30.24, 30.46, 1], [30.46, 30.66, 1.2], [30.66, 30.94, 0.8], [30.94, 31.50, 1.2], [31.5, 31.64, 0.8], [31.64, 31.92, 0.8], [31.92, 32.60, 0.8],
    [33.4, 33.96, 1.2], [33.96, 34.16, 1], [34.16, 34.36, 1.2], [34.36, 34.70, 1.2], [34.7, 35.14, 0.8], [35.14, 35.34, 0.8], [35.34, 35.64, 1], [35.64, 35.94, 1.2], [35.94, 36.28, 0.8], [36.28, 36.62, 1], [36.62, 37.04, 0.8], [37.04, 37.50, 1.2],
    [37.5, 37.88, 1.2], [37.88, 38.12, 0.8], [38.12, 38.50, 1.2], [38.5, 38.94, 0.8], [38.94, 39.04, 1.2], [39.04, 39.38, 0.8], [39.38, 39.86, 0.8], [39.86, 40.14, 0.8], [40.14, 40.40, 1.2], [40.4, 40.70, 0.8], [40.7, 40.98, 0.8], [40.98, 41.80, 1.2],
    [42.46, 43.02, 0.8], [43.02, 43.16, 0.8], [43.16, 43.54, 1], [43.54, 43.96, 1.2], [44.28, 44.54, 1.2], [44.88, 45.10, 1.2], [45.1, 45.42, 0.8], [45.42, 45.52, 0.8], [45.52, 45.68, 1], [45.68, 45.96, 1.2], [46.24, 46.38, 1.2], [46.84, 46.91, 1.2],
    [46.84, 47.52, 1.2], [47.52, 47.78, 1.2], [48.44, 48.50, 1.2], [48.44, 49.06, 0.8], [49.06, 49.40, 0.8], [49.4, 49.66, 0.8], [49.66, 49.92, 1], [49.92, 50.20, 0.8], [50.2, 50.48, 1.2], [50.48, 50.88, 0.8],
    [50.88, 51.68, 1.2], [52.22, 52.40, 1.2], [52.86, 52.92, 1.2], [52.88, 53.06, 1.2], [53.06, 53.28, 1.2], [53.28, 53.54, 1], [53.54, 54.14, 1.2], [54.14, 54.52, 0.8], [54.52, 54.88, 1.2], [54.88, 55.40, 1.2], [55.4, 55.64, 1.2], [55.64, 55.86, 1.2], [56.12, 56.24, 1.2], [56.24, 56.40, 1.2], [56.4, 56.66, 0.8], [56.66, 56.88, 1.2],
    [56.88, 57.10, 1.2], [57.1, 57.52, 0.8], [57.52, 57.68, 1], [57.68, 58.10, 0.8], [58.1, 58.52, 1.2], [58.52, 59.08, 1.2],
    [61.52, 61.82, 1.2], [61.82, 62.14, 0.8], [62.14, 62.44, 1.2], [62.44, 62.60, 0.8], [62.6, 62.90, 0.8], [62.9, 63.10, 1.2], [63.1, 63.28, 0.8],
    [63.28, 63.60, 1], [63.6, 63.90, 0.8], [63.9, 64.10, 0.8], [64.1, 64.44, 1], [64.44, 64.60, 1.2], [64.6, 64.74, 0.8], [64.74, 64.88, 1.2], [64.88, 65.18, 0.8], [65.18, 65.50, 0.8],
    [65.98, 66.10, 0.8], [66.1, 66.38, 1.2], [66.92, 66.98, 1.2], [66.92, 67.16, 1], [67.16, 67.44, 0.8],
    [67.44, 67.98, 0.8], [67.98, 68.14, 0.8], [68.14, 68.44, 1.2], [68.44, 68.98, 1], [68.98, 69.34, 0.8],
    [69.34, 69.90, 1.2], [69.9, 70.02, 0.8], [70.02, 70.26, 1.2], [70.76, 70.90, 1.2], [70.9, 71.06, 1.2], [71.06, 71.48, 0.8],
    [71.48, 71.98, 1.2], [71.98, 72.14, 1.2], [72.14, 72.52, 1.2], [72.52, 72.92, 1], [72.92, 73.08, 1.2], [73.08, 73.52, 0.8],
    [73.52, 74.04, 1.2], [74.04, 74.46, 0.8], [74.46, 75.02, 1], [75.02, 75.10, 1], [75.1, 75.46, 1.2],
    [75.46, 75.90, 1], [75.9, 76.12, 0.8], [76.12, 76.38, 0.8], [76.64, 77.00, 1], [77, 77.12, 1.2], [77.12, 77.38, 1.2],
    [78.86, 79.46, 1], [79.46, 80.06, 1.2], [80.06, 80.18, 0.8], [80.18, 80.44, 0.8], [80.44, 80.74, 1], [80.74, 81.10, 1.2],
    [81.86, 82.16, 0.8], [82.16, 82.38, 0.8], [82.38, 82.66, 0.8], [82.66, 82.92, 0.8], [82.92, 83.18, 1.2], [83.18, 83.56, 1.2],
    [84.5, 85.10, 0.8], [85.1, 85.36, 1.2],
    [124.38, 125.02, 0.8], [125.02, 125.14, 0.8], [125.14, 125.50, 1], [125.5, 125.92, 1.2], [126.28, 126.46, 1.2], [127.08, 127.14, 1.2], [127.28, 127.40, 0.8], [127.4, 127.50, 0.8], [127.5, 127.66, 1], [127.66, 127.96, 1.2], [128.26, 128.36, 1.2], [129, 129.06, 1.2], [129.32, 129.38, 1.2], [129.38, 129.56, 0.8], [129.56, 129.84, 1], [129.84, 130.18, 1], [130.18, 130.38, 1.2], [130.38, 130.54, 1.2], [130.54, 130.88, 1.2],
    [130.88, 131.40, 0.8], [131.4, 131.72, 0.8], [131.72, 132.02, 1.2], [132.02, 132.18, 0.8], [132.18, 132.48, 0.8], [132.48, 133.08, 1.2], [133.08, 133.86, 1.2], [134.52, 134.59, 1.2], [135.06, 135.12, 1.2], [135.26, 135.32, 1.2], [135.26, 135.60, 1], [135.6, 136.10, 1.2], [136.1, 136.52, 0.8], [136.52, 137.04, 1.2],
    [137.04, 137.58, 0.8], [137.58, 137.78, 0.8], [137.78, 138.18, 1.2], [138.18, 138.74, 1.2], [138.74, 138.86, 0.8], [139.32, 139.42, 0.8], [139.42, 139.62, 0.8], [139.62, 139.96, 1.2], [139.96, 140.46, 1], [140.46, 140.64, 0.8], [140.64, 140.94, 0.8],
    [140.94, 142.58, 0.8], [142.58, 142.82, 1.2], [143.5, 144.08, 1.2], [144.08, 144.44, 0.8],
    [147.12, 148.08, 1.2], [148.08, 148.26, 0.8], [148.26, 148.44, 1.2], [148.74, 149.12, 0.8],
    [149.45, 150.26, 1.1],
];

// Camera distance, stage angle, travel, step weight, and lighting change at musical sections.
const sections = [
    {at: 0, name: "intro", close: .79, angle: -.21, pace: .16, steps: .11, light: 0xefa974},
    {at: 9.25, name: "count-in", close: .16, angle: .23, pace: .56, steps: .36, light: 0xf4bc6e},
    {at: 16.45, name: "verse", close: .48, angle: -.12, pace: .67, steps: .42, light: 0xf29a69},
    {at: 33.1, name: "build", close: .56, angle: .21, pace: .35, steps: .29, light: 0xff7065},
    {at: 42.15, name: "chorus", close: .27, angle: -.24, pace: .73, steps: .54, light: 0xffc16a},
    {at: 60.75, name: "verse", close: .49, angle: .14, pace: .61, steps: .39, light: 0xef9180},
    {at: 77.68, name: "warning", close: .91, angle: -.27, pace: .12, steps: .10, light: 0xf0767a},
    {at: 85.88, name: "solo", close: .12, angle: .30, pace: .99, steps: .66, light: 0xa17be9},
    {at: 103.55, name: "solo", close: .36, angle: -.30, pace: .95, steps: .65, light: 0x72a7ea},
    {at: 114.80, name: "solo", close: .06, angle: .26, pace: .88, steps: .62, light: 0xe789c1},
    {at: 124.1, name: "finale", close: .33, angle: -.16, pace: .79, steps: .59, light: 0xffb365},
    {at: 141.15, name: "outro", close: .87, angle: .19, pace: .13, steps: .09, light: 0xffa88e},
    {at: 151.2, name: "outro", close: .79, angle: -.21, pace: .16, steps: .11, light: 0xefa974},
];

// Hand targets in facing-relative space, measured from each shoulder.
const beckon = [[-.09, -.04, .28], [.12, -.31, .07]];
const chest = [[-.06, -.19, .15], [-.04, -.14, .18]];
const offer = [[-.24, -.14, .17], [.24, -.13, .17]];
const small = [[.05, -.16, .22], [-.05, -.16, .22]];
const pointDown = [[-.07, -.38, .22], [.12, -.29, -.02]];
const warning = [[-.19, .12, .23], [.16, -.24, .12]];
const shrug = [[-.24, -.09, .10], [.24, -.09, .10]];
const wave = [[-.19, .19, .13], [.14, -.32, .03]];
const palmsIn = [[-.11, -.19, .21], [.11, -.19, .21]];
const cues = [
    [0.42, 1.50, beckon], [1.52, 3.42, chest], [5.06, 6.9, beckon], [6.92, 8.9, wave],
    [16.95, 18.66, offer], [20.9, 22.05, chest], [23.28, 24.98, offer],
    [25.08, 26.55, shrug], [28.96, 30.14, beckon], [30.23, 32.68, palmsIn],
    [33.58, 35.41, offer], [35.67, 37.42, shrug], [38.95, 41.9, warning],
    [46.96, 48.06, pointDown], [48.42, 50.87, offer], [53.34, 54.96, beckon],
    [55.13, 57.14, offer], [57.35, 59.12, shrug],
    [61.77, 63.24, palmsIn], [63.34, 64.60, offer], [64.85, 65.54, beckon],
    [65.88, 67.51, shrug], [67.68, 69.2, warning], [69.30, 71.48, beckon],
    [71.64, 73.38, chest], [73.56, 75.42, small], [75.54, 77.54, pointDown],
    [77.72, 79.48, warning], [79.48, 81.16, beckon], [81.86, 83.70, pointDown],
    [84.25, 85.53, chest],
    [129.24, 130.13, palmsIn], [130.17, 131.01, chest], [131.42, 133.10, warning],
    [135.36, 137.07, offer], [137.23, 138.90, pointDown], [139.18, 141.02, shrug],
    [142.28, 143.03, beckon], [143.50, 144.48, chest], [147.18, 149.22, wave],
    [149.27, 150.51, chest],
];

const digs = [43.71, 44.41, 44.98, 51.66, 52.34, 52.95, 125.68, 126.39, 127.04, 133.73, 134.51, 135.04];
const spins = [89.4, 98.0, 107.9, 119.4];
const beatLength = .5;
const beatOrigin = .39;

const mix = (a, b, p) => a + (b-a)*p;
const clamp = n => Math.min(1, Math.max(0, n));
function ease(n) {
    const t = clamp(n);
    return t*t*(3-2*t);
}

function pulse(time, from, to, edge) {
    return ease((time-from)/edge) * ease((to-time)/edge);
}

function lastAtOrBefore(records, time, getTime) {
    let first = 0;
    let last = records.length;
    while (first < last) {
        const middle = (first+last) >>> 1;
        if (getTime(records[middle]) <= time) first = middle+1;
        else last = middle;
    }
    return first-1;
}

export function samplePerformance(time, pose) {
    const sectionIndex = Math.max(0, lastAtOrBefore(sections, time, section => section.at));
    const section = sections[sectionIndex];
    const previous = sections[sectionIndex-1] ?? section;
    const cut = ease((time-section.at)/.72);
    const drive = mix(previous.pace, section.pace, cut);
    const beat = (time-beatOrigin)/beatLength * Math.PI*2;
    const groove = Math.sin(beat);
    const shift = Math.sin(beat*.25);
    const steady = section.name === "warning" || section.name === "outro" || section.name === "intro";
    const instrumental = section.name === "solo";
    const chorus = section.name === "chorus" || section.name === "finale";
    const laugh = pulse(time, 149.42, 150.8, .24);
    pose.section = section.name;
    pose.close = mix(previous.close, section.close, cut);
    pose.angle = mix(previous.angle, section.angle, cut) + .065*shift;
    pose.previousLight = previous.light;
    pose.light = section.light;
    pose.lightBlend = cut;
    pose.steps = mix(previous.steps, section.steps, cut);
    pose.accent = (1 + Math.cos(beat))*.5;
    pose.x = drive*(.30*shift + .21*Math.sin(beat/16));
    pose.z = drive*(.12*Math.sin(beat*.25 + 1) + .085*Math.sin(beat/16));
    pose.bounce = drive*(.009+.012*groove) + laugh*.014*Math.sin(beat*2);
    pose.facing = -.11 + drive*.28*Math.cos(beat*.25);
    pose.pitch = -.042 + .06*drive*groove - .095*laugh;
    pose.roll = .09*drive*shift;
    pose.tilt = -.055*Math.cos(beat*.25) + .11*laugh;
    pose.nod = .035*drive*groove + .085*pulse(time, 77.75, 78.85, .18);

    for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const arm = pose.arms[i];
        const sweep = Math.sin(beat*.5 + i*Math.PI);
        arm[0] = side*(.13+.07*drive*sweep);
        arm[1] = -.32 + drive*(chorus ? .19 : .11)*sweep;
        arm[2] = .047 + drive*.13*Math.cos(beat*.5+i*Math.PI);
    }
    if (instrumental) {
        const riff = Math.sin(beat*.25);
        const drum = Math.sin(beat*2);
        // Air guitar and downbeat strums give the long instrumental its own movement.
        pose.arms[0][0] = .02 + .04*riff;
        pose.arms[0][1] = -.27 + .075*drum;
        pose.arms[0][2] = .18;
        pose.arms[1][0] = .19 + .06*riff;
        pose.arms[1][1] = -.13 + .08*riff;
        pose.arms[1][2] = .26;
        let turns = 0;
        for (const spin of spins) turns += ease((time-spin)/.98);
        pose.facing += Math.PI*2*turns;
        pose.roll += .13*riff;
    }

    const cueIndex = lastAtOrBefore(cues, time, cue => cue[0]);
    const cue = cues[cueIndex];
    if (cue && time < cue[1]) {
        const blend = pulse(time, cue[0], cue[1], Math.min(.21,(cue[1]-cue[0])*.35));
        for (let i = 0; i < 2; i++) {
            const target = cue[2][i];
            for (let component = 0; component < 3; component++) {
                pose.arms[i][component] = mix(pose.arms[i][component], target[component], blend);
            }
        }
        if (cue[2] === wave) pose.arms[0][0] += blend*.07*Math.sin(beat*1.5);
        if (cue[2] === beckon) pose.arms[0][2] += blend*.045*groove;
    }
    let windup = 0;
    let strike = 0;
    for (const hit of digs) {
        windup = Math.max(windup, pulse(time,hit-.24,hit+.02,.12));
        strike = Math.max(strike, pulse(time,hit-.035,hit+.27,.09));
    }
    if (windup || strike) {
        pose.pitch += .17*strike-.10*windup;
        pose.bounce -= .021*strike;
        for (const arm of pose.arms) {
            arm[1] += .24*windup-.13*strike;
            arm[2] += .13*strike + .10*windup;
        }
    }
    const word = vocals[lastAtOrBefore(vocals,time,word => word[0])];
    const wordTime = word ? time-word[0] : -1;
    const voiced = word && time < word[1];
    pose.mouth = voiced
        ? (.43+.51*Math.abs(Math.sin(wordTime*(steady ? 19 : 13)+.8)))
            * ease(wordTime/.033) * ease((word[1]-time)/.046)
        : 0;
    pose.vowel = voiced ? word[2] : 1;
    pose.blink = Math.max(pulse(time, 7.98, 8.27, .11), pulse(time % 4.19,3.61,3.83,.085));
    pose.wink = pulse(time, 148.35, 148.81, .13);
    return pose;
}
