// Face + on-screen text boxes per sampled frame (Apple Vision). usage: swift qa_vision.swift <video> <out.json> [fps]
// Boxes normalized, top-left origin [x, y, w, h].
import AVFoundation
import Vision
import Foundation
let a = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let fps = a.count > 3 ? Double(a[3])! : 2.0
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero; gen.requestedTimeToleranceAfter = .zero
gen.maximumSize = CGSize(width: 1080, height: 1920)
func flip(_ r: CGRect) -> [Double] { [Double(r.minX), Double(1 - r.maxY), Double(r.width), Double(r.height)].map { ($0 * 10000).rounded() / 10000 } }
var out: [[String: Any]] = []
var t = 0.0
let dur = CMTimeGetSeconds(asset.duration)
while t < dur {
  if let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil) {
    let f = VNDetectFaceRectanglesRequest()
    let x = VNRecognizeTextRequest(); x.recognitionLevel = .accurate; x.usesLanguageCorrection = false; x.minimumTextHeight = 0.012
    try? VNImageRequestHandler(cgImage: img).perform([f, x])
    let faces = (f.results ?? []).map { flip($0.boundingBox) }
    let texts: [[String: Any]] = (x.results ?? []).compactMap { o in
      guard let c = o.topCandidates(1).first else { return nil }
      return ["s": c.string, "b": flip(o.boundingBox)] }
    out.append(["t": (t * 100).rounded() / 100, "faces": faces, "texts": texts])
  }
  t += 1.0 / fps
}
try! JSONSerialization.data(withJSONObject: out).write(to: URL(fileURLWithPath: a[2]))
print("frames \(out.count)")
