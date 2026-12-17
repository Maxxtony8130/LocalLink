import React from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

const ink = '#1C1B36',
  blue = '#5146EA',
  lime = '#D4F998';
function Portrait({ right = false }: { right?: boolean }) {
  const skin = right ? '#BA674B' : '#FFC39E';
  return (
    <G>
      <Rect x={3} y={6} width={110} height={170} rx={22} fill={ink} />
      <Rect
        width={110}
        height={170}
        rx={22}
        fill={right ? '#FFDCCC' : '#BEBBFF'}
        strokeWidth={4}
        stroke={ink}
      />
      <Rect x={39} y={7} width={32} height={6} rx={3} fill={ink} />
      {!right && (
        <Path
          fill={ink}
          d="M17 107 Q10 97 20 72 C18 11 93 14 91 71 Q104 99 86 116 L24 118Z"
        />
      )}
      <Path
        fill={right ? blue : lime}
        d="M3 137Q8 114 43 106H67Q102 114 107 137V149Q107 167 89 167H22Q3 167 3 149Z"
      />
      <Path fill={skin} d="M43 88V108Q55 131 67 108V88Z" />
      <Path fill="#201530" opacity={0.23} d="M43 91L67 90V101Q52 111 43 106Z" />
      <Circle cx={28} cy={77} r={7} fill={skin} />
      <Circle cx={82} cy={77} r={7} fill={skin} />
      <Rect x={28} y={37} width={54} height={65} rx={26} fill={skin} />
      <Path
        fill={ink}
        d={
          right
            ? 'M27 71Q17 65 22 55 C10 39 29 30 35 32 C40 19 61 22 64 30 Q85 25 85 40Q100 48 82 71L76 53Q52 60 38 52Z'
            : 'M26 73Q19 26 56 31Q94 29 83 75Q62 69 48 47Q41 61 26 73Z'
        }
      />
      <G fill={ink}>
        <Ellipse cx={44} cy={73} rx={2.4} ry={3.5} />
        <Ellipse cx={66} cy={73} rx={2.4} ry={3.5} />
      </G>
      {right && (
        <G fill="none" strokeWidth={2} stroke={ink}>
          <Circle cx={43} cy={73} r={10} />
          <Circle cx={67} cy={73} r={10} />
          <Path d="M53 72H57" />
        </G>
      )}
      <Path
        d="M47 86Q55 94 63 86"
        strokeWidth={2.5}
        strokeLinecap="round"
        fill="none"
        stroke={ink}
      />
      <Path
        d="M21 143V160M89 143V160"
        stroke={ink}
        strokeWidth={2}
        opacity={0.24}
      />
      <Rect
        x={39}
        y={156}
        width={32}
        height={3}
        rx={1.5}
        fill={ink}
        opacity={0.62}
      />
    </G>
  );
}
export function Artwork() {
  return (
    <Svg viewBox="0 0 360 255" width="100%" height="100%">
      <Ellipse
        cx={180}
        cy={137}
        rx={168}
        ry={87}
        fill="#E9E7FF"
        transform="rotate(-12 180 137)"
      />
      <Ellipse
        cx={180}
        cy={140}
        rx={174}
        ry={85}
        stroke="#B2ACFF"
        strokeDasharray="4 6"
        strokeWidth={1.5}
        fill="none"
        transform="rotate(15 180 140)"
      />
      <G transform="translate(36 42) rotate(-11 55 85)">
        <Portrait />
      </G>
      <G transform="translate(207 53) rotate(11 55 85)">
        <Portrait right />
      </G>
      <G
        transform="translate(179 41)"
        fill="none"
        stroke={blue}
        strokeLinecap="round"
        strokeWidth={5}
      >
        <Path d="M-23 -8Q0 -27 23 -8 M-14 2Q0 -10 14 2 M-4 12Q0 9 4 12" />
      </G>
      <Circle
        cx={180}
        cy={147}
        r={30}
        fill={blue}
        stroke="#F8F8FF"
        strokeWidth={5}
      />
      <Rect x={166} y={138} width={19} height={18} rx={4} fill="white" />
      <Path d="M188 143L195 139V155L188 151Z" fill={lime} />
      <Path
        d="M305 12Q306 29 322 30Q306 31 305 48Q303 31 288 30Q303 29 305 12M28 186Q30 200 43 202Q30 204 28 218Q26 204 13 202Q26 200 28 186"
        fill={blue}
      />
      <Circle cx={80} cy={17} r={5} fill="#FF996F" />
      <Circle cx={330} cy={192} r={6} fill="#FF996F" />
    </Svg>
  );
}
