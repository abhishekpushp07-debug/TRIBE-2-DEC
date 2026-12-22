// One way to turn a stranger's picture into ours: the asked size, square pixels, ordinary (SDR) BT.709 colour. ffmpeg
// has already applied the rotation when a frame reaches these filters.
import type { Video } from "./inspect.ts";

export interface Size {
  w: number;
  h: number;
}

/** An even frame rate from the first moment of the file, so that picture and sound stay together. */
export const steady = (fps: number): string => `fps=fps=${fps}:start_time=0`;

/** A picture as a 16x16 grey print: enough to prove later that a finished quality shows what was judged. */
export const TINY = "scale=16:16:flags=area,format=gray";

const TAGS = "setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709";

/** The judge's model learnt on bicubic pictures; what people see keeps more of its lines with lanczos. */
export function look(
  video: Pick<Video, "transfer" | "matrix">,
  { w, h }: Size,
  flags: "bicubic" | "lanczos" = "bicubic",
): string {
  const { transfer, matrix } = video;
  const from = matrix === "bt2020nc" ? "bt2020" : matrix;
  if (transfer === "sdr")
    return `scale=${w}:${h}:flags=${flags}:in_color_matrix=${from}:out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv420p,${TAGS}`;
  const linear = `zscale=tin=${transfer}:min=bt2020nc:pin=bt2020:rin=tv:t=linear:npl=100,format=gbrpf32le`;
  const mapped = "zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv";
  return `scale=${w}:${h}:flags=${flags},setsar=1,${linear},${mapped},format=yuv420p,${TAGS}`;
}
