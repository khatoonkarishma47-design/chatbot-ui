import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, MessageCircle, Sparkles, Volume2, VolumeX, Mic, MicOff } from 'lucide-react';
import './App.css';

const API_URL = 'http://localhost:5010/api/chat';

function App() {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [currentTopic, setCurrentTopic] = useState('');
  const [topics, setTopics] = useState([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Text-to-Speech function
  const speak = useCallback((text) => {
    if (!voiceEnabled || !text) return;
    
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;
    
    // Try to use a good English voice
    const voices = window.speechSynthesis.getVoices();
    const englishVoice = voices.find(voice => 
      voice.lang.startsWith('en') && voice.name.includes('Female')
    ) || voices.find(voice => voice.lang.startsWith('en')) || voices[0];
    
    if (englishVoice) {
      utterance.voice = englishVoice;
    }
    
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    
    window.speechSynthesis.speak(utterance);
  }, [voiceEnabled]);

  // Initialize speech recognition - create fresh instance each time
  const startListening = () => {
    // Stop any existing recognition first
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // Ignore errors when stopping
      }
      recognitionRef.current = null;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in your browser. Please use Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      console.log('Speech recognition started');
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      console.log('Recognized:', transcript);
      setInputValue(transcript);
    };

    recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
      if (event.error === 'not-allowed') {
        alert('Microphone access denied. Please allow microphone access in your browser settings and refresh the page.');
      } else if (event.error === 'no-speech') {
        // Don't show alert for no-speech, just reset
        console.log('No speech detected, try again');
      }
    };

    recognition.onend = () => {
      console.log('Speech recognition ended');
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    
    try {
      recognition.start();
      setIsListening(true);
    } catch (e) {
      console.error('Failed to start recognition:', e);
      setIsListening(false);
    }
  };

  // Load voices
  useEffect(() => {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  }, []);

  const toggleListening = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setInputValue(''); // Clear input before listening
      startListening();
    }
  };

  const stopSpeaking = () => {
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  useEffect(() => {
    fetchTopics();
    const welcomeMsg = "Hello! I'm your friendly chatbot. I can discuss various topics with you including technology, science, history, sports, music, movies, food, travel, health, and books. What would you like to talk about?";
    addBotMessage(welcomeMsg, null);
    // Speak welcome message after a short delay
    setTimeout(() => speak(welcomeMsg), 500);
  }, []);

  const fetchTopics = async () => {
    try {
      const response = await fetch(`${API_URL}/topics`);
      if (response.ok) {
        const data = await response.json();
        setTopics(data);
      }
    } catch (error) {
      console.error('Failed to fetch topics:', error);
    }
  };

  const addBotMessage = (content, followUpQuestion) => {
    const fullMessage = followUpQuestion 
      ? `${content}\n\n${followUpQuestion}`
      : content;
    
    setMessages(prev => [...prev, {
      role: 'assistant',
      content: fullMessage,
      timestamp: new Date().toISOString()
    }]);
  };

  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;

    const userMessage = {
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: userMessage.content,
          topic: currentTopic,
          conversationHistory: messages
        })
      });

      if (response.ok) {
        const data = await response.json();
        setCurrentTopic(data.currentTopic);
        const fullResponse = data.followUpQuestion 
          ? `${data.response} ${data.followUpQuestion}`
          : data.response;
        addBotMessage(data.response, data.followUpQuestion);
        // Speak the bot's response
        speak(fullResponse);
      } else {
        const errorMsg = "Sorry, I'm having trouble connecting. Please try again.";
        addBotMessage(errorMsg, null);
        speak(errorMsg);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMsg = "Sorry, I couldn't connect to the server. Make sure the backend is running.";
      addBotMessage(errorMsg, null);
      speak(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const selectTopic = (topic) => {
    setInputValue(`Let's talk about ${topic}`);
  };

  return (
    <div className="app-container">
      <header className="chat-header">
        <div className="header-content">
          <div className="logo-section">
            <Bot size={32} className="bot-icon" />
            <h1>AI Chatbot</h1>
          </div>
          <div className="header-controls">
            {currentTopic && (
              <div className="current-topic">
                <Sparkles size={16} />
                <span>Topic: {currentTopic}</span>
              </div>
            )}
            <button 
              className={`voice-toggle ${voiceEnabled ? 'active' : ''}`}
              onClick={() => {
                if (isSpeaking) stopSpeaking();
                setVoiceEnabled(!voiceEnabled);
              }}
              title={voiceEnabled ? 'Disable voice' : 'Enable voice'}
            >
              {voiceEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
          </div>
        </div>
      </header>

      <div className="main-content">
        <aside className="topics-sidebar">
          <h3><MessageCircle size={18} /> Topics</h3>
          <div className="topics-list">
            {topics.filter(t => t !== 'general').map(topic => (
              <button
                key={topic}
                className={`topic-btn ${currentTopic === topic ? 'active' : ''}`}
                onClick={() => selectTopic(topic)}
              >
                {topic.charAt(0).toUpperCase() + topic.slice(1)}
              </button>
            ))}
          </div>
        </aside>

        <main className="chat-container">
          <div className="messages-container">
            {messages.length === 0 ? (
              <div className="welcome-message">
                <Bot size={64} className="welcome-icon" />
                <h2>Welcome to AI Chatbot!</h2>
                <p>Start a conversation by typing a message or selecting a topic from the sidebar.</p>
              </div>
            ) : (
              messages.map((message, index) => (
                <div
                  key={index}
                  className={`message ${message.role === 'user' ? 'user-message' : 'bot-message'}`}
                >
                  <div className="message-avatar">
                    {message.role === 'user' ? (
                      <User size={20} />
                    ) : (
                      <Bot size={20} />
                    )}
                  </div>
                  <div className="message-content">
                    <div className="message-text">
                      {message.content.split('\n').map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                    <span className="message-time">
                      {new Date(message.timestamp).toLocaleTimeString([], { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}
                    </span>
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="message bot-message">
                <div className="message-avatar">
                  <Bot size={20} />
                </div>
                <div className="message-content">
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="input-container">
            <div className="input-wrapper">
              <button
                className={`mic-btn ${isListening ? 'listening' : ''}`}
                onClick={toggleListening}
                disabled={isLoading}
                title={isListening ? 'Stop listening' : 'Speak your message'}
              >
                {isListening ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={isListening ? "Listening..." : "Type or speak your message..."}
                disabled={isLoading}
              />
              <button
                className="send-btn"
                onClick={sendMessage}
                disabled={!inputValue.trim() || isLoading}
              >
                <Send size={20} />
              </button>
            </div>
            {isSpeaking && (
              <div className="speaking-indicator">
                <Volume2 size={16} className="pulse" />
                <span>Speaking...</span>
                <button onClick={stopSpeaking} className="stop-btn">Stop</button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
