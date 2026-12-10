import './nester.css';

export type NesterPose = 'idle' | 'wave' | 'point';

/**
 * Nester, le compagnon de visite.
 *
 * Dessin vectoriel au trait : aplats limités, ombres franches, visage
 * asymétrique et grands yeux. Les pièces sont séparées pour animer le
 * chapeau, les pans de cravate, la raquette et les bras indépendamment.
 */
export function NesterCharacter({
  walking = false,
  leaving = false,
  talking = false,
  pose = 'idle',
  facing = 1,
  pointAngle = 0,
}: {
  walking?: boolean;
  leaving?: boolean;
  talking?: boolean;
  pose?: NesterPose;
  facing?: 1 | -1;
  pointAngle?: number;
}) {
  const className = [
    'nstr-character',
    walking ? 'is-walking' : '',
    leaving ? 'is-leaving' : '',
    talking ? 'is-talking' : '',
    pose === 'wave' ? 'is-waving' : '',
    pose === 'point' ? 'is-pointing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className="nstr-flip" style={{ transform: `scaleX(${facing})` }}>
      <svg viewBox="0 0 150 210" className={className} aria-hidden="true" focusable="false">
        <defs>
          <pattern
            id="nstr-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <line x1="0" y1="0" x2="0" y2="6" stroke="#0d1714" strokeWidth="0.8" />
          </pattern>
        </defs>

        <ellipse cx="75" cy="204" rx="34" ry="4.5" fill="#000000" opacity="0.34" />

        {/* Raquette, derrière le corps */}
        <g className="nstr-part--racket">
          <path d="M43 124 L29 69" stroke="#15201c" strokeWidth="5.6" strokeLinecap="round" />
          <path d="M43 124 L29 69" stroke="#8a5b3a" strokeWidth="3.2" strokeLinecap="round" />
          <g transform="rotate(-24 20 50)">
            <ellipse
              cx="20"
              cy="50"
              rx="13.5"
              ry="18.5"
              fill="#f7eedb"
              opacity="0.24"
              stroke="#15201c"
              strokeWidth="5"
            />
            <ellipse
              cx="20"
              cy="50"
              rx="13.5"
              ry="18.5"
              fill="none"
              stroke="#d4ad5f"
              strokeWidth="2.8"
            />
            <g stroke="#f7eedb" strokeWidth="0.85" opacity="0.78">
              <path d="M14 36v28M20 33v34M26 36v28" />
              <path d="M9.5 44h21M8 50h24M9.5 56h21" />
            </g>
          </g>
          <path d="M29 69 q-2 4 -1 8" fill="none" stroke="#d4ad5f" strokeWidth="1.6" />
        </g>

        {/* Jambes */}
        <g className="nstr-leg nstr-leg--back">
          <path
            d="M61 128 C60 146 61 166 62 187 L75 187 C76 166 77 146 79 128 Z"
            fill="#eee3cf"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M71 134 C70 152 71 170 72 185"
            stroke="#d7c7ab"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M58 186 C55 193 59 198 67 198 L76 198 C78 194 74 189 71 186 Z"
            fill="#4a2e24"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M67 187 C72 188 74 192 75 195 L69 197 C65 194 65 190 67 187 Z" fill="#efe5d3" />
          <path d="M59 193 h7" stroke="#2f1c16" strokeWidth="1" strokeLinecap="round" />
        </g>
        <g className="nstr-leg nstr-leg--front">
          <path
            d="M80 128 C80 148 84 168 86 189 L99 189 C98 168 94 148 93 128 Z"
            fill="#f2e8d5"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M89 134 C89 152 91 170 93 186"
            stroke="#d7c7ab"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M83 188 C80 195 84 200 92 200 L104 200 C107 195 102 190 98 188 Z"
            fill="#4a2e24"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M92 188 C97 189 100 193 101 196 L95 199 C90 196 89 192 92 188 Z" fill="#f4ead8" />
          <path d="M84 194 h7" stroke="#2f1c16" strokeWidth="1" strokeLinecap="round" />
        </g>

        {/* Cou, sous le col */}
        <path
          d="M68 83 L83 83 L85 99 C79 104 70 104 65 99 Z"
          fill="#f4cba3"
          stroke="#15201c"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M68 88 C73 93 78 94 83 90 L84 97 C79 101 71 101 66 97 Z"
          fill="#dda87c"
          opacity="0.75"
        />

        {/* Veste, gilet, cravate */}
        <g className="nstr-part--torso">
          <path
            d="M60 94 C67 100 83 100 90 94 L94 136 C84 142 66 142 56 136 Z"
            fill="#f8f1e2"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M69 103 C73 109 77 109 81 103 L80 133 C76 136 72 136 68 133 Z"
            fill="#f1e6d2"
            opacity="0.9"
          />
          <path
            d="M49 94 C56 89 63 90 68 96 L72 136 C66 141 56 141 51 136 C47 122 46 106 49 94 Z"
            fill="#23584c"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M101 94 C94 89 87 90 82 96 L78 136 C84 141 94 141 99 136 C103 122 104 106 101 94 Z"
            fill="#23584c"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M49 95 C52 107 52 121 53 135 C49 128 48 109 49 95 Z"
            fill="#173f36"
            opacity="0.7"
          />
          <path
            d="M101 95 C99 109 99 122 98 135 C102 128 103 110 101 95 Z"
            fill="#173f36"
            opacity="0.7"
          />
          <path
            d="M62 93 L70 98 L66 114 L56 102 Z"
            fill="#2c6b5d"
            stroke="#15201c"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M88 93 L80 98 L84 114 L94 102 Z"
            fill="#2c6b5d"
            stroke="#15201c"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M59 133 C68 138 82 138 91 133 L92 139 C82 144 68 144 58 139 Z"
            fill="#efe5d1"
            stroke="#15201c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M58 137 C67 142 83 142 92 137"
            stroke="#d7c7ab"
            strokeWidth="1.2"
            fill="none"
          />

          <path
            d="M65 88 L73 96 L67 101 L61 95 Z"
            fill="#f8f1e2"
            stroke="#15201c"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M85 88 L77 96 L83 101 L89 95 Z"
            fill="#f8f1e2"
            stroke="#15201c"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M69 96 C72 94 79 94 82 96 L80 103 C77 106 74 106 71 103 Z"
            fill="#8e3145"
            stroke="#15201c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            className="nstr-part--tie"
            d="M71 103 C68 111 70 121 67 130 L73 128 C74 119 76 113 78 105 Z"
            fill="#8e3145"
            stroke="#15201c"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            className="nstr-part--tie nstr-part--tail2"
            d="M80 104 C83 111 82 118 84 125 L79 124 C78 117 77 110 77 105 Z"
            fill="#7e2a3c"
            stroke="#15201c"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <circle cx="76" cy="100" r="1.4" fill="#d4ad5f" stroke="#15201c" strokeWidth="0.6" />
          <path
            d="M88 115 l4 -2 l1 5 l-4 2 Z"
            fill="#f8f1e2"
            stroke="#15201c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="76" cy="121" r="1.25" fill="#d4ad5f" />
          <circle cx="76" cy="129" r="1.25" fill="#d4ad5f" />
          <path
            d="M89 113 l4 6 M91 121 l3 5"
            stroke="#0d1714"
            strokeWidth="0.8"
            opacity="0.2"
            strokeLinecap="round"
          />
        </g>

        {/* Bras qui tient la raquette */}
        <g className="nstr-arm nstr-arm--racket">
          <path
            d="M55 100 C50 108 47 116 44 123"
            fill="none"
            stroke="#15201c"
            strokeWidth="9.5"
            strokeLinecap="round"
          />
          <path
            d="M55 100 C50 108 47 116 44 123"
            fill="none"
            stroke="#23584c"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path d="M45 119 l4 4" stroke="#f8f1e2" strokeWidth="3" strokeLinecap="round" />
          <path d="M50 105 L46 116" stroke="#6b4a2f" strokeWidth="4.5" strokeLinecap="round" opacity="0.55" />
          <path
            d="M44 122 c-2 2 -1 6 2 7 c3 1 6 -1 6 -4 c0 -3 -3 -5 -6 -3 Z"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M43 124 c-3 -1 -5 1 -4 3 c1 2 3 2 4 1"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>

        {/* Bras libre : repos, salut, ou main tendue */}
        <g className="nstr-arm nstr-arm--rest">
          <path
            d="M97 100 C103 106 104 114 101 120"
            fill="none"
            stroke="#15201c"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M97 100 C103 106 104 114 101 120"
            fill="none"
            stroke="#23584c"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M99 117 l4 2" stroke="#f8f1e2" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M101 120 c-2 2 -1 6 2 7 c3 1 6 -1 6 -4 c0 -3 -3 -5 -6 -3 Z"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M100 123 c-3 -1 -5 1 -4 3 c1 2 3 2 4 1"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </g>
        <g className="nstr-arm nstr-arm--wave">
          <path
            d="M97 100 C108 98 114 92 116 84 C118 78 118 74 117 70"
            fill="none"
            stroke="#15201c"
            strokeWidth="9.5"
            strokeLinecap="round"
          />
          <path
            d="M97 100 C108 98 114 92 116 84 C118 78 118 74 117 70"
            fill="none"
            stroke="#23584c"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path d="M113 73 l6 -2" stroke="#f8f1e2" strokeWidth="3.2" strokeLinecap="round" />
          <path
            d="M116 69 c-4 -1 -6 -4 -5 -8 c1 -4 5 -5 8 -3 c3 2 3 6 1 8 Z"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M112 65 c-3 0 -4 2 -3 4 c1 1 3 1 4 0"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M114 61 l-1 -5 M118 60 l1 -5 M121 62 l3 -4"
            stroke="#15201c"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
        <g
          className="nstr-arm nstr-arm--point"
          style={{ transform: `rotate(${pointAngle}deg)` }}
        >
          <path
            d="M95 96 C103 99 109 105 116 108 C121 110 126 106 129 101 L133 104 C129 111 121 114 114 112 C106 109 100 104 93 101 Z"
            fill="#23584c"
            stroke="#15201c"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M127 98 L133 101 L129 109 L123 106 Z"
            fill="#f8f1e2"
            stroke="#15201c"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M129 98 C134 96 139 99 138 103 C137 107 132 108 128 105 Z"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M136 102 L143 100 C145 100 146 102 144 103 L137 105 Z"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M132 105 C130 106 130 108 132 108"
            fill="none"
            stroke="#15201c"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>

        {/* Tête */}
        <g className="nstr-part--head">
          <path
            d="M48 55 C42 52 39 56 40 62 C41 68 46 69 50 66"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M48 58 C44 57 43 60 44 63 C45 66 48 66 49 64"
            fill="none"
            stroke="#dda87c"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M104 53 C110 50 113 55 111 61 C110 66 105 67 101 63"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M104 56 C108 55 109 58 108 61 C107 64 104 64 103 62"
            fill="none"
            stroke="#dda87c"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          <path
            d="M47 57 C46 42 52 32 66 28 C82 23 98 29 105 42 C110 52 108 64 103 72 C98 84 88 90 76 90 C63 90 53 83 49 72 C47 67 47 62 47 57 Z"
            fill="#f4cba3"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M46 58 C45 43 51 31 66 26 C84 20 100 28 106 42 C108 46 108 50 107 54 C100 44 91 39 78 39 C64 39 54 46 49 57 Z"
            fill="#33251c"
            stroke="#15201c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M51 56 C53 48 59 43 68 41"
            stroke="#5a4130"
            strokeWidth="1.4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M95 32 C99 33 102 36 103 40"
            stroke="#5a4130"
            strokeWidth="1.4"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M51 58 C50 62 50 66 51 69"
            stroke="#33251c"
            strokeWidth="3"
            strokeLinecap="round"
          />

          <path
            d="M50 36 C64 40 92 40 104 35 L102 42 C90 46 64 46 51 41 Z"
            fill="#dda87c"
            opacity="0.5"
          />

          <g className="nstr-part--hat">
            <g transform="translate(0 -5) rotate(-4 76 30)">
              <path
                d="M54 30 L54 25 C54 19 55 14 57 11 L95 11 C97 15 98 20 99 25 L99 30 Z"
                fill="#e7cd93"
                stroke="#15201c"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path d="M88 11 C93 13 97 18 99 24 L99 30 L93 30 C93 23 91 16 87 11 Z" fill="#d9bd80" opacity="0.7" />
              <path d="M57 11 L95 11" stroke="#c9a96b" strokeWidth="1.3" fill="none" />
              <path d="M54 27 C67 31 87 31 100 27 L100 32 C88 36 66 36 55 32 Z" fill="#7e2a3a" />
              <path
                d="M56 28 C67 31 86 31 99 28"
                stroke="#9c3b4c"
                strokeWidth="1.2"
                fill="none"
              />
              <path
                d="M43 33 C58 27 77 26 93 30 C102 31 108 34 111 37 C101 41 89 43 76 42 C61 41 50 38 43 33 Z"
                fill="#e7cd93"
                stroke="#15201c"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M43 33 C55 37 66 39 78 39 C91 39 102 36 111 37"
                fill="none"
                stroke="#c9a96b"
                strokeWidth="1.6"
              />
              <circle cx="60" cy="29" r="1.5" fill="#d4ad5f" stroke="#15201c" strokeWidth="0.6" />
            </g>
          </g>

          <g className="nstr-eye nstr-eye--left">
            <path
              d="M53 58 C57 51 67 49 72 54 C75 58 71 64 65 65 C58 66 54 62 53 58 Z"
              fill="#fbf7ee"
              stroke="#15201c"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <g className="nstr-pupil">
              <circle cx="63" cy="58" r="4.6" fill="#6b4a2f" />
              <circle cx="63" cy="58" r="2.1" fill="#231913" />
              <circle cx="64.3" cy="56.4" r="1.2" fill="#ffffff" />
            </g>
            <path
              d="M53.5 57 C58 51 66 50 71 54"
              fill="none"
              stroke="#15201c"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
          <g className="nstr-eye nstr-eye--right">
            <path
              d="M80 55 C84 49 92 49 96 53 C99 57 95 61 89 62 C84 63 81 59 80 55 Z"
              fill="#fbf7ee"
              stroke="#15201c"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <g className="nstr-pupil">
              <circle cx="88" cy="55" r="4.1" fill="#6b4a2f" />
              <circle cx="88" cy="55" r="1.9" fill="#231913" />
              <circle cx="89.1" cy="53.7" r="1" fill="#ffffff" />
            </g>
            <path
              d="M80.5 54 C84.5 49 91 49 95.5 53"
              fill="none"
              stroke="#15201c"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>

          <path
            d="M53 45 C58 41 65 41 70 44"
            fill="none"
            stroke="#33251c"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M82 43 C88 40 94 41 98 44"
            fill="none"
            stroke="#33251c"
            strokeWidth="2"
            strokeLinecap="round"
          />

          <path
            d="M72 58 C70 61 71 63 74 63 L75 59 Z"
            fill="#dda87c"
            opacity="0.5"
          />
          <path
            d="M76 56 C73 60 74 63 77 63 C79 63 80 62 81 61"
            fill="none"
            stroke="#15201c"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="79.5" cy="62.5" r="0.7" fill="#15201c" opacity="0.7" />

          <g className="nstr-mouth">
            <path
              className="nstr-mouth--closed"
              d="M68 76 C73 81 82 81 87 75"
              fill="none"
              stroke="#5b2b2b"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M88 74 C90 74 91 76 90 77"
              fill="none"
              stroke="#8b4a44"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <g className="nstr-mouth--open">
              <ellipse
                cx="77"
                cy="78"
                rx="5.4"
                ry="4.8"
                fill="#5b2230"
                stroke="#15201c"
                strokeWidth="1.2"
              />
              <ellipse cx="77" cy="81.5" rx="2.8" ry="1.5" fill="#d97a7c" />
            </g>
          </g>

          <ellipse cx="55" cy="70" rx="5" ry="2.8" fill="#e48f79" opacity="0.28" />
          <ellipse cx="97" cy="67" rx="4.5" ry="2.5" fill="#e48f79" opacity="0.24" />
          <path
            d="M98 71 C95 82 87 89 76 91 L76 87 C87 85 93 78 96 69 Z"
            fill="#dda87c"
            opacity="0.32"
          />
          <path
            d="M97 68 C96 79 90 87 82 90"
            fill="none"
            stroke="#dda87c"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.8"
          />
          <path
            d="M72 86 C75 88 79 88 82 86"
            fill="none"
            stroke="#dda87c"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          <circle
            cx="63"
            cy="58"
            r="12"
            fill="#cfe8dc"
            fillOpacity="0.12"
            stroke="#15201c"
            strokeWidth="3.6"
          />
          <circle cx="63" cy="58" r="12" fill="none" stroke="#d4ad5f" strokeWidth="2.2" />
          <circle cx="52.5" cy="53" r="1.2" fill="#d4ad5f" stroke="#15201c" strokeWidth="0.5" />
          <path
            className="nstr-glint"
            d="M55 51 C59 47 65 47 69 50"
            fill="none"
            stroke="#fff8e6"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* Chaîne du monocle */}
        <g className="nstr-part--chain">
          <path
            d="M52 66 C46 78 50 92 63 101"
            fill="none"
            stroke="#15201c"
            strokeWidth="2.2"
            strokeDasharray="1.4 2.2"
          />
          <path
            d="M52 66 C46 78 50 92 63 101"
            fill="none"
            stroke="#d4ad5f"
            strokeWidth="1.2"
            strokeDasharray="1.4 2.2"
          />
          <circle cx="63" cy="101" r="1.8" fill="#d4ad5f" stroke="#15201c" strokeWidth="0.7" />
        </g>

        {/* Hachures discrètes, comme au crayon */}
        <g
          stroke="#0d1714"
          strokeWidth="0.8"
          opacity="0.18"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M90 110 l4 6 M92 118 l3 5 M93 126 l2 4" />
          <path d="M67 148 l3 5 M66 158 l3 5 M65 168 l2 4" />
        </g>
        <path
          d="M58 137 C67 141 83 141 92 137"
          fill="none"
          stroke="url(#nstr-hatch)"
          strokeWidth="3"
          opacity="0.22"
        />
      </svg>
    </span>
  );
}
