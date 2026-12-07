/**
 * KoinXLoader — on-brand loading animation for KoinX Support Hub.
 * Pure inline SVG (traced from the official KoinX colour logo) + CSS. No image requests.
 *
 *   <PageLoader />                     full logo, centred in the page area (route/page loading)
 *   <PageLoader fullscreen />          fixed overlay over the whole app (app boot / auth check)
 *   <InlineLoader label="Saving…" />   small X mark + text (buttons, cards, table bodies)
 *   <KoinXLoader logo="full" | "mark" motion="assemble" | "flip" size="sm|md|lg|number" />
 *
 * Respects prefers-reduced-motion (falls back to a gentle opacity pulse).
 */
import { useId, type CSSProperties } from "react";
import "./KoinXLoader.css";

const PATHS = {
  letters:
    "M796 664.5C819.5 660.7 840.3 649.3 854 632.7C860.4 625 868.4 609 871.1 598.5C874.2 586.8 874.2 565 871.2 552.5C865 527.3 848.5 507.2 824.5 495.4C807.4 487.1 799.6 485.5 776 485.6C759.4 485.6 755.4 486 748.8 487.8C718.7 496.1 697 514.3 686.2 540.2C681.2 552.3 679.7 562 680.2 579.4C680.7 592.9 681 595.5 683.8 604C693.1 632.1 715.4 653.1 744.8 661.5C749.6 662.9 756.2 664.4 759.5 664.9C769.3 666.3 785.8 666.1 796 664.5ZM513 634.4L513 605.8L528.2 590.1C536.5 581.5 543.6 574.5 544 574.5C544.4 574.5 561 594.4 580.9 618.8L617.1 663L648.1 663C665.1 663 679 662.8 679 662.5C679 662.1 584.7 543 580.4 538C579.3 536.7 587 528 634.1 477.6C664.3 445.2 689 418.5 689 418.3C689 418.2 675.8 418 659.6 418L630.3 418L572.5 478.8C540.7 512.2 514.3 539.6 513.8 539.8C513.4 540 513 512.7 513 479.1L513 418L486.5 418L460 418L460 540.5L460 663L486.5 663L513 663L513 634.4ZM959 575L959 487L933.5 487L908 487L908 575L908 663L933.5 663L959 663L959 575ZM1058.2 613.2C1058.6 565.1 1058.6 563.3 1060.8 556.9C1065 544.4 1073.6 535.4 1085.4 531.3C1093.3 528.5 1109.8 528.8 1116.7 531.9C1123.5 534.9 1130.1 542 1133.1 549.6L1135.5 555.5L1135.8 609.3L1136.1 663.1L1150.7 662.8L1165.4 662.5L1176.7 647L1188 631.5L1187.6 589C1187.3 553.4 1187 545.3 1185.5 539C1181.9 522.9 1173.4 508.4 1162.8 499.9C1155.5 494.1 1143.1 488.5 1133.1 486.5C1121.5 484.1 1099.7 484.9 1089 488C1079.3 490.8 1067.8 496.8 1061.2 502.6L1056 507.2L1056 497.1L1056 487L1031.5 487L1007 487L1007 575L1007 663L1032.4 663L1057.9 663L1058.2 613.2ZM764.8 622.5C744.2 616.9 731.8 599.4 731.7 576.1C731.6 555 740.3 539.4 756.6 531.4C763.2 528.1 765 527.6 773.9 527.2C782 526.8 785 527.1 790.7 528.8C804.4 533 814.6 543.5 819.3 558.4C823.3 571.4 821.9 589.4 815.8 601.4C812.9 607 804.9 615.2 799.2 618.3C789.3 623.7 775.3 625.4 764.8 622.5Z",
  coin: "M941.2 472.8C955.4 465.2 965.2 446.6 961.1 435C959.4 430 951.8 420.3 947.9 418.1C936.1 411.4 915.7 421.7 907.4 438.5C903.5 446.5 902.8 457.8 905.9 462.7C908.3 466.6 917.6 474 922.2 475.7C927 477.5 934.6 476.3 941.2 472.8Z",
  xTop: "M1314 469C1317.5 465.5 1318.9 468.2 1293.3 430.8L1283.9 417L1245.4 417C1224.3 417 1207 417.2 1207 417.5C1207 418.2 1238.6 463.8 1240.9 466.4C1244.5 470.6 1247 470.9 1280.2 471C1310.7 471 1312.1 470.9 1314 469Z",
  xMain:
    "M1367 541.3C1414 474.4 1452.9 419.1 1453.3 418.4C1454 417.2 1447.9 417 1416.8 417.1L1379.5 417.1L1291.5 539.6C1243.1 606.9 1203.4 662.3 1203.3 662.7C1203.1 663.2 1220.7 663.4 1242.2 663.2L1281.5 662.9L1367 541.3Z",
  xBot: "M1459.4 662.8C1455.1 655.8 1426.1 615.7 1423.5 613.2L1420 610L1386.2 610C1350.5 610 1350 610.1 1350 614.6C1350 615.9 1356.7 627.1 1365 639.7L1380 662.5L1419.2 663C1440.8 663.3 1458.9 663.6 1459.3 663.8C1459.8 663.9 1459.8 663.4 1459.4 662.8Z",
} as const;

const FACETS = {
  main: "1203,663 1432,447 1454,417 1281,663",
  top: "1207,417 1318,470 1240,471",
  bot: "1350,610 1424,610 1460,664",
} as const;

/** Change to 'flip' to use Option B everywhere. */
export const DEFAULT_MOTION: "assemble" | "flip" = "assemble";

const VIEWBOX = { full: "450 335 1020 340", mark: "1195 405 275 270" } as const;
const WIDTHS = {
  full: { sm: 96, md: 180, lg: 260 },
  mark: { sm: 18, md: 28, lg: 48 },
} as const;

export type KoinXLoaderSize = "sm" | "md" | "lg" | number;

export interface KoinXLoaderProps {
  logo?: "full" | "mark";
  motion?: "assemble" | "flip";
  size?: KoinXLoaderSize;
  label?: string | null;
  tone?: "brand" | "onDark";
  className?: string;
  style?: CSSProperties;
}

export function KoinXLoader({
  logo = "full",
  motion = DEFAULT_MOTION,
  size = "md",
  label = "Loading…",
  tone = "brand",
  className,
  style,
}: KoinXLoaderProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `kx-${uid}-${name}`;
  const width = typeof size === "number" ? size : WIDTHS[logo][size];
  const isFull = logo === "full";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      className={["kx-loader", `kx-loader--${logo}`, `kx-loader--${motion}`, `kx-loader--${tone}`, className]
        .filter(Boolean)
        .join(" ")}
      style={style}
    >
      <svg
        className="kx-loader__svg"
        viewBox={VIEWBOX[logo]}
        width={width}
        height={(width * (isFull ? 340 : 270)) / (isFull ? 1020 : 275)}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={id("main")} x1="0" y1="417" x2="0" y2="663" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFC800" />
            <stop offset="1" stopColor="#FE8A01" />
          </linearGradient>
          <linearGradient id={id("facet")} x1="0" y1="417" x2="0" y2="663" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFB000" />
            <stop offset="1" stopColor="#FE7801" />
          </linearGradient>
          <linearGradient id={id("sheen")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={id("cMain")}>
            <path d={PATHS.xMain} />
          </clipPath>
          <clipPath id={id("cTop")}>
            <path d={PATHS.xTop} />
          </clipPath>
          <clipPath id={id("cBot")}>
            <path d={PATHS.xBot} />
          </clipPath>
          <clipPath id={id("cX")}>
            <path d={PATHS.xMain} />
            <path d={PATHS.xTop} />
            <path d={PATHS.xBot} />
          </clipPath>
          <clipPath id={id("cCoin")}>
            <path d={PATHS.coin} />
          </clipPath>
        </defs>

        {isFull && (
          <>
            <path className="kx-loader__letters" d={PATHS.letters} />
            <g className="kx-loader__coin">
              <path className="kx-loader__coin-rim" d={PATHS.coin} />
              <g clipPath={`url(#${id("cCoin")})`}>
                <path className="kx-loader__coin-face" d={PATHS.coin} transform="translate(-4 -4)" />
              </g>
            </g>
          </>
        )}

        <g className="kx-loader__x">
          <g className="kx-loader__x-top">
            <path d={PATHS.xTop} fill="#FFC800" />
            <polygon points={FACETS.top} fill="#F69300" clipPath={`url(#${id("cTop")})`} />
          </g>
          <g className="kx-loader__x-main">
            <path d={PATHS.xMain} fill={`url(#${id("main")})`} />
            <polygon points={FACETS.main} fill={`url(#${id("facet")})`} clipPath={`url(#${id("cMain")})`} />
          </g>
          <g className="kx-loader__x-bot">
            <path d={PATHS.xBot} fill="#FE7B01" />
            <polygon points={FACETS.bot} fill="#F69300" clipPath={`url(#${id("cBot")})`} />
          </g>
          <g clipPath={`url(#${id("cX")})`}>
            <rect
              className="kx-loader__sheen"
              x="1140"
              y="400"
              width="120"
              height="280"
              fill={`url(#${id("sheen")})`}
            />
          </g>
        </g>
      </svg>
      {label ? <span className="kx-loader__label">{label}</span> : null}
    </div>
  );
}

export function PageLoader({
  fullscreen = false,
  ...props
}: Omit<KoinXLoaderProps, "logo"> & { fullscreen?: boolean }) {
  return (
    <div className={fullscreen ? "kx-page kx-page--fullscreen" : "kx-page"}>
      <KoinXLoader logo="full" {...props} />
    </div>
  );
}

export function InlineLoader(props: Omit<KoinXLoaderProps, "logo">) {
  return <KoinXLoader logo="mark" size="sm" {...props} />;
}

export default KoinXLoader;