// Person matte with Apple Vision (VNGeneratePersonSegmentationRequest, .accurate), temporally smoothed.
// usage: swift vmatte.swift <in.mp4> <W> <H>   -> raw 8-bit gray frames (W x H) on stdout, one per video frame.
import AVFoundation
import Vision
import CoreImage
import Foundation

let a = CommandLine.arguments
let url = URL(fileURLWithPath: a[1])
let W = Int(a[2])!, H = Int(a[3])!
let asset = AVURLAsset(url: url)
let track = asset.tracks(withMediaType: .video)[0]
let reader = try! AVAssetReader(asset: asset)
let out = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
reader.add(out); reader.startReading()
let ctx = CIContext(options: [.useSoftwareRenderer: false])
let req = VNGeneratePersonSegmentationRequest()
req.qualityLevel = .accurate
req.outputPixelFormat = kCVPixelFormatType_OneComponent8
var prev: [Float]? = nil
var buf = [UInt8](repeating: 0, count: W * H)
let stdout = FileHandle.standardOutput
var n = 0
while let sb = out.copyNextSampleBuffer(), let pb = CMSampleBufferGetImageBuffer(sb) {
    let h = VNImageRequestHandler(cvPixelBuffer: pb, options: [:])
    try? h.perform([req])
    var cur = [Float](repeating: 0, count: W * H)
    if let m = req.results?.first?.pixelBuffer {
        let ci = CIImage(cvPixelBuffer: m)
        let sx = CGFloat(W) / ci.extent.width, sy = CGFloat(H) / ci.extent.height
        let scaled = ci.transformed(by: CGAffineTransform(scaleX: sx, y: sy))
        var raw = [UInt8](repeating: 0, count: W * H)
        ctx.render(scaled, toBitmap: &raw, rowBytes: W, bounds: CGRect(x: 0, y: 0, width: W, height: H), format: .L8, colorSpace: nil)
        for i in 0..<(W * H) { cur[i] = Float(raw[i]) }
    }
    if let p = prev { for i in 0..<(W * H) { cur[i] = 0.6 * cur[i] + 0.4 * p[i] } }   // temporal smoothing (less edge flicker)
    prev = cur
    for i in 0..<(W * H) { buf[i] = UInt8(max(0, min(255, cur[i]))) }
    stdout.write(Data(buf))
    n += 1
}
FileHandle.standardError.write("frames \(n)\n".data(using: .utf8)!)
