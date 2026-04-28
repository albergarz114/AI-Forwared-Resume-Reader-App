import { useState, useEffect } from "react";
import constants, {
  buildPresenceChecklist,
  METRIC_CONFIG,
  MATCH_JOB_PROMPT,
} from "../constants.js";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min?url";
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function App() {
  const [aiReady, setAiReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [resumeText, setResumeText] = useState("");
  const [presenceChecklist, setPresenceChecklist] = useState([]);
  const [jobDescription, setJobDescription] = useState("");
  const [jobMatch, setJobMatch] = useState(null);


  useEffect(() => {
    const interval = setInterval(() => {
      if(window.puter?.ai?.chat) {
        setAiReady(true);
        clearInterval(interval);
      }
    }, 300);
    return () => clearInterval(interval);
  }, []);

  const extractPDFText = async(file) => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument( {data: arrayBuffer}).promise;
    const texts = await Promise.all(
      Array.from( { length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)
      .then((page) => page.getTextContent().then((tc) => tc.items.map((i) => i.str).join(" "))
    ))
  );
    return texts.join("\n").trim();
  };


  const parseJSONResponse = (reply) => {
    try {
      const match = reply.match(/\{[\s\S]*\}/);
      const parsed = match ? JSON.parse(match[0]) : {};
      if(!parsed.overallScore && !parsed.error) {
        throw new Error("Invalid AI response");
      }
      return parsed;
    } catch(err) {
      throw new Error(`Failed to parse AI response: ${err.message}`);
    }
  };


  const analyzeResume = async (text) => {
    const prompt = constants.ANALYZE_RESUME_PROMPT.replace(
      "{{DOCUMENT_TEXT}}",
      text
    );
    const response = await window.puter.ai.chat(
      [
        { role: "system", content: "You are an expert resume reviewer..."},
        { role: "user", content: prompt },
      ],
      {
        model: "gpt-4o",
      }
    );
    const result = parseJSONResponse(
      typeof response === "string" ? response : response.message?.content || ""
    );
    if (result.error) throw new Error(result.error);
    return result;
  };


  const matchJobDescription = async (text) => {
    const prompt = MATCH_JOB_PROMPT
      .replace("{{RESUME_TEXT}}", text)
      .replace("{{JOB_DESCRIPTION}}", jobDescription);
    const response = await window.puter.ai.chat(
      [
        { role: "system", content: "You are an expert resume and job description analyst." },
        { role: "user", content: prompt },
      ],
      { model: "gpt-4o" }
    );
    const raw = typeof response === "string" ? response : response.message?.content || "";
    const match = raw.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || file.type !== "application/pdf") {
      return alert("Please upload a PDF file only.");
    }
    setUploadedFile(file);
    setIsLoading(true);
    setAnalysis(null);
    setResumeText("");
    setPresenceChecklist([]);

    try {
      const text = await extractPDFText(file);
      setResumeText(text);
      setPresenceChecklist(buildPresenceChecklist(text));
      setAnalysis(await analyzeResume(text));
      if (jobDescription.trim()) {
        setJobMatch(await matchJobDescription(text));
      }
    } catch(err) {
      alert(`Error: ${err.message}`);
      reset();
    } finally {
      setIsLoading(false);
    }
  };

  const reset = () => {
    setUploadedFile(null);
    setAnalysis(null);
    setResumeText("");
    setPresenceChecklist([]);
    setJobDescription("");
    setJobMatch(null);
  };

  return (
    <div className="min-h-screen bg-main-gradient p-4 sm:p-6 lg:p-8 flex items-center justify-center">
      <div className="max-w-5xl mx-auto w-full">

      
      <div className="text-center mb-6">
        <h1 className="text-5xl sm: text-6xl
        lg:text-7xl font-light bg-gradient-to-r
        from-cyan-300 via-teal-200 to-sky-300
        bg-clip-text text-transparent mb-2">AI Resume Analyzer</h1>
        <p className="text-slate-300 text-sm sm:text-base">Upload your PDF resume and get instant AI feedback</p>
      </div>

      {!uploadedFile && (
        <div className="upload-area">

          <div className="upload-zone">

            <div>📈</div>
            <h3 className="text-x1 sm:text-2xl text-slate-200 mb-2">Upload Your Resume</h3>
            <p className="text-slate-400 mb-4 sm:mb-6 text-sm:text-base">PDF files only * Get instant analysis</p>

            <input type="file"
            accept=".pdf"
            onChange={handleFileUpload}
            disabled={!aiReady}
            className="hidden"
            id="file-upload"
            />
            <label htmlFor="file-upload" className={`inline-block btn-primary ${!aiReady ? "opacity-50 cursor-not-allowed" : " "}`}>Choose PDF File</label>
          </div>

          <div className="mt-6">
            <label className="block text-slate-300 text-sm font-medium mb-2">
              💼 Job Description <span className="text-slate-500 font-normal">(optional — paste from LinkedIn, Stepstone, Glassdoor, XING, Indeed, etc.)</span>
            </label>
            <textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste a job description from LinkedIn, Stepstone, Glassdoor, XING, Indeed, or any other job board to see how well your resume matches..."
              rows={6}
              className="w-full bg-slate-700/50 text-slate-200 text-sm rounded-lg border border-slate-600/50 p-3 placeholder-slate-500 focus:outline-none focus:border-teal-500/70 resize-none"
            />
          </div>
        </div>
      )}
      {isLoading && (
        <div className="p-6 sm:p-8 max-w-md mx-auto">
          <div className="text-center">
            <div className="loading-spinner"></div>
            <h3 className="text-1g sm:text-xl text-slate-200 mb-2">Analyzing Your Resume</h3>
            <p className="text-slate-400 text-sm sm:text-base">Please wait while AI reviews your resume...</p>
          </div>
        </div>
      )}

      {analysis && uploadedFile && (
        <div className="space-y-6 p-4 sm:px-8 lg:px-16">
          <div className="file-info-card">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div><span>📩</span></div>
                <div>
                  <h3>Analysis Complete</h3>
                  <p>{uploadedFile.name}</p>
                </div>
              </div>
              <div>
                <button onClick={reset}>New Analysis</button>
              </div>
            </div>
          </div>
          <div className="score-card">
            <div>
              <div>
                <span>🏆</span>
                <h2>Overall Score</h2>
              </div>
              <div className="relative">
                <p>{analysis.overallScore || "7"}</p>
              </div>
              <div className={`inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-full ${
                parseInt(analysis.overallScore) >= 8 ? "score-status-excellent" : parseInt(analysis.overallScore) >= 6 ? "score-status-good" : "score-status-improvement"
              }`}>
                <span>{parseInt(analysis.overallScore) >= 8 ? "🔆" : parseInt(analysis.overallScore) >= 6 ? "⭐️" : "📈"}</span>
                <span>{parseInt(analysis.overallScore) >= 8 ? "Excellent" : parseInt(analysis.overallScore) >= 6 ? "Good" : "Needs Improvement"}</span>
              </div>
            </div>
            <div className="progress-bar">
              <div className={`h-full rounded-full transition-all duration-1000 ease-out shadow-sm ${parseInt(analysis.overallScore) >= 8 ? "progress-excellent" : parseInt(analysis.overallScore) >= 6 ? "progress-good" : "progress-improvement"}`} style={{width: `${(parseInt(analysis.overallScore) / 10) * 100}%`}}></div>
              <p>Score based on content quality, formatting, and keyword usage</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="feature-card-green group">
                <div><span className="text-green-300 text-xl">✔</span>
                <h4>Top Strengths</h4>
                <div className="space-y-2 text-left">
                  {analysis.strengths.slice(0, 3).map((strength, index) => (
                    <div key={index} className="list-item-green">
                      <span>·</span>
                      <span>{strength}</span>
                    </div>
                  ))}
                </div>
                </div>
              </div>
              <div className="feature-card-orange group">
                <div><span className="text-orange-300 text-xl">⚠</span>
                <h4>Top Improvements</h4>
                <div className="space-y-2 text-left">
                  {analysis.improvements.slice(0, 3).map((improvement, index) => (
                    <div key={index} className="list-item-orange">
                      <span>·</span>
                      <span>{improvement}</span>
                    </div>
                  ))}
                </div>
                </div>
              </div>
            </div>
          </div>

          {/* Summary Section */}
          <div className="section-card">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-xl">📋</span>
              <h3 className="text-slate-200 text-xl font-semibold">Summary</h3>
            </div>
            <div className="summary-box">
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">{analysis.summary}</p>
            </div>
          </div>

          {/* Performance Metrics Section */}
          <div className="section-card">
            <div className="flex items-center gap-3 mb-6">
              <span className="text-xl">📊</span>
              <h3 className="text-slate-200 text-xl font-semibold">Performance Metrics</h3>
            </div>
            <div className="space-y-4">
              {METRIC_CONFIG.map((metric) => {
                const value = analysis.performanceMetrics?.[metric.key] ?? metric.defaultValue;
                return (
                  <div key={metric.key} className="group/item flex items-center gap-4">
                    <div className="icon-container bg-slate-700/50">
                      <span>{metric.icon}</span>
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between mb-1">
                        <span className="text-slate-300 text-sm font-medium">{metric.label}</span>
                        <span className="text-slate-400 text-sm">{value}/10</span>
                      </div>
                      <div className="progress-bar-small">
                        <div
                          className={`h-full rounded-full transition-all duration-1000 ease-out bg-gradient-to-r ${metric.colorClass} shadow-sm ${metric.shadowClass}`}
                          style={{ width: `${(value / 10) * 100}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Job Match Section */}
          {jobMatch && (
            <div className="section-card">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-xl">💼</span>
                <h3 className="text-slate-200 text-xl font-semibold">Job Description Match</h3>
              </div>

              <div className="flex items-center gap-4 mb-6">
                <div className="icon-container-xl bg-slate-700/50 border-slate-600/50">
                  <span className="text-2xl font-bold text-teal-300">{jobMatch.matchScore}</span>
                </div>
                <div>
                  <p className="text-slate-400 text-sm">Match Score</p>
                  <div className="progress-bar mt-1" style={{ width: "200px" }}>
                    <div
                      className={`h-full rounded-full transition-all duration-1000 ease-out ${parseInt(jobMatch.matchScore) >= 8 ? "progress-excellent" : parseInt(jobMatch.matchScore) >= 6 ? "progress-good" : "progress-improvement"}`}
                      style={{ width: `${(parseInt(jobMatch.matchScore) / 10) * 100}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              <div className="summary-box mb-6">
                <p className="text-slate-300 text-sm leading-relaxed">{jobMatch.summary}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="info-box-emerald">
                  <h4 className="text-emerald-300 font-medium mb-3">✅ Matched Keywords</h4>
                  <div className="flex flex-wrap gap-2">
                    {jobMatch.matchedKeywords.map((kw, i) => (
                      <span key={i} className="px-3 py-1 bg-emerald-500/20 text-emerald-300 rounded-lg border border-emerald-500/30 text-sm">{kw}</span>
                    ))}
                  </div>
                </div>
                <div className="info-box-violet">
                  <h4 className="text-violet-300 font-medium mb-3">❌ Missing Keywords</h4>
                  <div className="flex flex-wrap gap-2">
                    {jobMatch.missingKeywords.map((kw, i) => (
                      <span key={i} className="px-3 py-1 bg-violet-500/20 text-violet-300 rounded-lg border border-violet-500/30 text-sm">{kw}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      )}
    </div>
    </div>
  );
}

export default App;
