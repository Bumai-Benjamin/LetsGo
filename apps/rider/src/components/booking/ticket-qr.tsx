import QRCode from "qrcode";
import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

/**
 * The booking's QR ticket. Drawn on the phone from the ticket code, so it shows
 * without signal (FR-R-38). Always dark on white, so scanners read it in dark mode too.
 */
export function TicketQr({
  code,
  size = 220,
}: {
  code: string;
  size?: number;
}) {
  const path = useMemo(() => {
    const qr = QRCode.create(code, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    let d = "";
    for (let y = 0; y < n; y += 1)
      for (let x = 0; x < n; x += 1)
        if (qr.modules.get(x, y)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
    return { d, n: n + 4 };
  }, [code]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR code ticket"
      testID="ticket-qr"
      style={{ padding: 8, backgroundColor: "#FFFFFF", borderRadius: 16 }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${path.n} ${path.n}`}>
        <Rect x={0} y={0} width={path.n} height={path.n} fill="#FFFFFF" />
        <Path d={path.d} fill="#1E2B3C" />
      </Svg>
    </View>
  );
}
