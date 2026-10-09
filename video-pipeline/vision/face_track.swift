// Face + hand boxes per frame with Apple Vision. usage: swift face_track.swift <video> <out.json> [fps]
// Boxes are normalized to the frame, top-left origin: [x, y, w, h].
import AVFoundation
import Vision
import Foundation

let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1])
let outURL = URL(fileURLWithPath: args[2])
let fps = args.count > 3 ? Double(args[3])! : 10.0

let asset = AVURLAsset(url: url)
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
gen.maximumSize = CGSize(width: 720, height: 1280)
let dur = CMTimeGetSeconds(asset.duration)

func flip(_ r: CGRect) -> [Double] {
    [Double(r.minX), Double(1 - r.maxY), Double(r.width), Double(r.height)].map { ($0 * 10000).rounded() / 10000 }
}

var frames: [[String: Any]] = []
var t = 0.0
while t < dur {
    if let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil) {
        let face = VNDetectFaceRectanglesRequest()
        let hands = VNDetectHumanHandPoseRequest()
        hands.maximumHandCount = 2
        try? VNImageRequestHandler(cgImage: img).perform([face, hands])
        var rec: [String: Any] = ["t": (t * 1000).rounded() / 1000]
        if let f = face.results?.max(by: { $0.boundingBox.width < $1.boundingBox.width }) { rec["face"] = flip(f.boundingBox) }
        var hb: [[Double]] = []
        for h in hands.results ?? [] {
            let pts = (try? h.recognizedPoints(.all))?.values.filter { $0.confidence > 0.3 } ?? []
            if pts.count < 4 { continue }
            let xs = pts.map { $0.location.x }, ys = pts.map { $0.location.y }
            hb.append(flip(CGRect(x: xs.min()!, y: ys.min()!, width: xs.max()! - xs.min()!, height: ys.max()! - ys.min()!)))
        }
        rec["hands"] = hb
        frames.append(rec)
    }
    t += 1.0 / fps
}
let data = try! JSONSerialization.data(withJSONObject: ["fps": fps, "frames": frames])
try! data.write(to: outURL)
print("frames: \(frames.count), with face: \(frames.filter { $0["face"] != nil }.count)")
