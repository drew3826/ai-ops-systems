// Person matte per frame with Apple Vision (for "graphic behind the speaker" beats).
// usage: swift seg.swift <video> <outdir> <start_s> <dur_s> [fps]
// Writes <outdir>/m%04d.png grayscale mattes (white = person) at the video's size.
import AVFoundation
import Vision
import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let url = URL(fileURLWithPath: a[1])
let outDir = URL(fileURLWithPath: a[2])
let start = Double(a[3])!, dur = Double(a[4])!
let fps = a.count > 5 ? Double(a[5])! : 30.0
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

let asset = AVURLAsset(url: url)
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
let ctx = CIContext()
let req = VNGeneratePersonSegmentationRequest()
req.qualityLevel = .accurate
req.outputPixelFormat = kCVPixelFormatType_OneComponent8

var n = 0
var t = start
while t < start + dur - 1e-6 {
    guard let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil) else { t += 1 / fps; continue }
    try? VNImageRequestHandler(cgImage: img).perform([req])
    if let mask = req.results?.first?.pixelBuffer {
        var ci = CIImage(cvPixelBuffer: mask)
        ci = ci.transformed(by: CGAffineTransform(scaleX: CGFloat(img.width) / ci.extent.width, y: CGFloat(img.height) / ci.extent.height))
        if let cg = ctx.createCGImage(ci, from: CGRect(x: 0, y: 0, width: img.width, height: img.height), format: .L8, colorSpace: CGColorSpaceCreateDeviceGray()) {
            n += 1
            let f = outDir.appendingPathComponent(String(format: "m%04d.png", n))
            let d = CGImageDestinationCreateWithURL(f as CFURL, UTType.png.identifier as CFString, 1, nil)!
            CGImageDestinationAddImage(d, cg, nil); CGImageDestinationFinalize(d)
        }
    }
    t += 1 / fps
}
print("mattes: \(n)")
