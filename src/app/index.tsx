import { Ionicons } from '@expo/vector-icons';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { router } from 'expo-router';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { addDoc, collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList, KeyboardAvoidingView, Platform,
  StyleSheet, Text,
  TextInput, TouchableOpacity,
  View
} from 'react-native';
import { auth, db } from '../../firebaseConfig'; // Ajuste o caminho conforme sua estrutura

const genAI = new GoogleGenerativeAI(process.env.EXPO_PUBLIC_GEMINI_API_KEY!);

// Modelo principal e reservas (usados se o principal estiver sobrecarregado)
const MODELOS = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];

const SYSTEM_INSTRUCTION =
  'Você é um Especialista Sênior em Segurança Ofensiva e Operações de Red Team. Seja direto, técnico e use a terminologia correta da indústria.';

const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Junta mensagens seguidas do mesmo autor e garante que o histórico começa pelo usuário
function montarHistorico(msgs: any[]) {
  const out: { role: string; parts: { text: string }[] }[] = [];
  for (const m of msgs) {
    const role = m.sender === 'user' ? 'user' : 'model';
    const last = out[out.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += '\n' + m.text;
    } else {
      out.push({ role, parts: [{ text: m.text }] });
    }
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

// Gera a resposta tentando de novo e trocando de modelo quando há sobrecarga
async function gerarResposta(chatHistory: any[], userText: string) {
  const historico = montarHistorico(chatHistory);
  let prompt = userText;

  // Se a última mensagem ficou sem resposta (falha anterior), junta com a nova
  if (historico.length && historico[historico.length - 1].role === 'user') {
    prompt = historico.pop()!.parts[0].text + '\n' + userText;
  }

  let ultimoErro: any;
  for (const nome of MODELOS) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        const model = genAI.getGenerativeModel({
          model: nome,
          systemInstruction: SYSTEM_INSTRUCTION,
        });
        const chat = model.startChat({ history: historico });
        const result = await chat.sendMessage(prompt);
        return result.response.text();
      } catch (e: any) {
        ultimoErro = e;
        const msg = String(e?.message ?? '');
        if (/\b404\b/.test(msg)) break; // modelo indisponível: passa para o próximo
        if (!/\b(503|429|500)\b/.test(msg)) throw e; // outros erros: não adianta repetir
        await esperar(1000 * 2 ** tentativa); // espera 1s, 2s, 4s
      }
    }
  }
  throw ultimoErro;
}

export default function ChatScreen() {
  const [message, setMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Verificar autenticação ao carregar
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.replace('/login'); // Se deslogou, manda para o login
      } else {
        setCurrentUser(user);
      }
    });
    return unsubscribeAuth;
  }, []);

  // 2. Carregar o histórico específico do usuário logado no Firebase
  useEffect(() => {
    if (!currentUser) return;

    const q = query(
      collection(db, 'chats'),
      where('userId', '==', currentUser.uid),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setChatHistory(msgs);
    });

    return unsubscribe;
  }, [currentUser]);

  const handleLogout = async () => {
    await signOut(auth);
    router.replace('/login');
  };

  const sendMessage = async () => {
    if (message.trim() === '' || !currentUser) return;
    const userText = message;
    setMessage('');
    setErrorMsg('');
    setIsLoading(true);

    try {
      // Salva pergunta do usuário vinculada ao UID
      await addDoc(collection(db, 'chats'), {
        text: userText,
        sender: 'user',
        userId: currentUser.uid,
        createdAt: new Date()
      });

            const aiText = await gerarResposta(chatHistory, userText);

            if (!aiText || !aiText.trim()) {
              throw new Error('O modelo devolveu uma resposta vazia.');
            }

            // Salva resposta da IA vinculada ao UID
      await addDoc(collection(db, 'chats'), {
        text: aiText,
        sender: 'ai',
        userId: currentUser.uid,
        createdAt: new Date()
      });
    } catch (error) {
      console.error('Erro no processamento:', error);
      setErrorMsg('Erro: ' + String((error as any)?.message ?? error).slice(0, 300));
    } finally {
      setIsLoading(false);
    }
  };

  const renderMessage = ({ item }: { item: any }) => (
    <View style={[styles.messageBubble, item.sender === 'user' ? styles.userBubble : styles.aiBubble]}>
      <Text style={item.sender === 'user' ? styles.userText : styles.aiText}>
        {item.text}
      </Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Cabeçalho Profissional */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Agente Red Team</Text>
          <Text style={styles.headerSubtitle}>{currentUser?.email}</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={22} color="#ef4444" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={chatHistory}
        keyExtractor={item => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.chatContainer}
      />

      {errorMsg !== '' && <Text style={styles.errorText}>{errorMsg}</Text>}

      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Descreva o log, processo ou desafio..."
          placeholderTextColor="#64748b"
          value={message}
          onChangeText={setMessage}
          editable={!isLoading}
        />
        <TouchableOpacity style={styles.sendButton} onPress={sendMessage} disabled={isLoading}>
          {isLoading ? <ActivityIndicator color="#0f172a" /> : <Ionicons name="send" size={18} color="#0f172a" />}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: {
    paddingTop: 50, paddingBottom: 15, paddingHorizontal: 20,
    backgroundColor: '#1e293b', flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center',
    borderBottomWidth: 1, borderColor: '#334155'
  },
  headerTitle: { color: '#10b981', fontSize: 18, fontWeight: 'bold', letterSpacing: 0.5 },
  headerSubtitle: { color: '#64748b', fontSize: 11, marginTop: 2 },
  logoutButton: { padding: 8, backgroundColor: '#0f172a', borderRadius: 8 },
  chatContainer: { padding: 15, paddingBottom: 30 },
  messageBubble: { maxWidth: '85%', padding: 15, borderRadius: 12, marginBottom: 15, borderWidth: 1, borderColor: '#334155' },
  userBubble: { backgroundColor: '#1e3a8a', alignSelf: 'flex-end', borderBottomRightRadius: 0 },
  aiBubble: { backgroundColor: '#1e293b', alignSelf: 'flex-start', borderBottomLeftRadius: 0 },
  userText: { color: '#f8fafc', fontSize: 15, lineHeight: 22 },
  aiText: { color: '#10b981', fontSize: 15, lineHeight: 22, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  errorText: { color: '#ef4444', textAlign: 'center', padding: 8, fontSize: 13 },
  inputContainer: { flexDirection: 'row', padding: 12, backgroundColor: '#1e293b', borderTopWidth: 1, borderColor: '#334155', paddingBottom: Platform.OS === 'ios' ? 25 : 12, alignItems: 'center' },
  input: { flex: 1, height: 48, backgroundColor: '#0f172a', borderRadius: 10, paddingHorizontal: 15, fontSize: 15, color: '#fff', borderWidth: 1, borderColor: '#334155' },
  sendButton: { backgroundColor: '#10b981', borderRadius: 10, height: 48, width: 48, justifyContent: 'center', alignItems: 'center', marginLeft: 10 },
});